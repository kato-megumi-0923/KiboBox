package main

import (
	"context"
	"embed"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/ui"
)

//go:embed web
var frontend embed.FS

type filterSetting struct {
	Name    string `json:"name"`
	Visible bool   `json:"visible"`
}

type IconSettings struct{}

type MapProgress struct{}

func (MapProgress) Load() ([]string, error) {
	dir, err := mapProgressDir()
	if err != nil {
		return nil, err
	}
	files, err := os.ReadDir(dir)
	completed := []string{}
	if os.IsNotExist(err) {
		return completed, nil
	}
	if err != nil {
		return nil, err
	}
	for _, file := range files {
		if file.IsDir() || !strings.HasSuffix(file.Name(), ".done") {
			continue
		}
		id, err := base64.RawURLEncoding.DecodeString(strings.TrimSuffix(file.Name(), ".done"))
		if err == nil {
			completed = append(completed, string(id))
		}
	}
	return completed, nil
}

func (MapProgress) Set(id string, completed bool) error {
	if id == "" || len(id) > 120 {
		return fmt.Errorf("无效的地图点位")
	}
	dir, err := mapProgressDir()
	if err != nil {
		return err
	}
	path := filepath.Join(dir, base64.RawURLEncoding.EncodeToString([]byte(id))+".done")
	if !completed {
		err := os.Remove(path)
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	return os.WriteFile(path, nil, 0600)
}

func mapProgressDir() (string, error) {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return "", fmt.Errorf("无法找到本机数据目录")
	}
	return filepath.Join(local, "KiboSelector", "map-progress"), nil
}

func (IconSettings) Apply(ctx context.Context, variant string) error {
	var asset string
	switch variant {
	case "brand":
		asset = "web/icons/brand.png"
	case "500609", "500610", "500611":
		asset = "web/data/art/" + variant + ".png"
	default:
		return fmt.Errorf("未知图标：%s", variant)
	}
	window := mygo.CallerWindow(ctx)
	if window == nil {
		return fmt.Errorf("无法找到当前窗口")
	}
	png, err := frontend.ReadFile(asset)
	if err != nil {
		return err
	}
	return window.SetIcon(png)
}

func webSpring(spring ui.SpringOptions) (string, int64) {
	duration := spring.SettleTime()
	const steps = 36
	samples := make([]string, 0, steps+1)
	for index := 0; index < steps; index++ {
		progress := spring.Progress(duration * time.Duration(index) / steps)
		samples = append(samples, fmt.Sprintf("%.5f", progress))
	}
	samples = append(samples, "1")
	return "linear(" + strings.Join(samples, ",") + ")", duration.Milliseconds()
}

func preload() string {
	// Use the same Snappy preset and tileSpring settings as MyGo's native gallery.
	snappy, snappyDuration := webSpring(ui.Snappy.Spring)
	gallery, galleryDuration := webSpring(ui.SpringOptions{Duration: 450 * time.Millisecond, Bounce: 0.12})
	return previousLayout() + fmt.Sprintf(
		"window.kiboMotion = {snappy: %q, snappyDuration: %d, gallery: %q, galleryDuration: %d};",
		snappy, snappyDuration, gallery, galleryDuration,
	)
}

func previousLayout() string {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return ""
	}
	raw, err := os.ReadFile(filepath.Join(local, "KiboSelector", "filters.json"))
	if err != nil {
		return ""
	}
	var layout []filterSetting
	if json.Unmarshal(raw, &layout) != nil || len(layout) == 0 {
		return ""
	}
	payload, err := json.Marshal(layout)
	if err != nil {
		return ""
	}
	return "window.kiboPreviousLayout = " + string(payload) + ";"
}

func main() {
	site, err := fs.Sub(frontend, "web")
	if err != nil {
		log.Fatal(err)
	}
	mygo.SetFrontend(site)
	mygo.App.SetName("星原奇波")
	mygo.Bind(IconSettings{})
	mygo.Bind(MapProgress{})
	mygo.Bind(PetLibrary{})
	mygo.App.WhenReady(func() {
		title, pageURL, stateKey := "星原奇波", "/", "catalog"
		if strings.EqualFold(filepath.Base(os.Args[0]), "KiboMap.exe") {
			title, pageURL, stateKey = "奇波地图", "/?standalone=map", "map"
		}
		mygo.NewWindow(mygo.WindowOptions{
			Title:           title,
			Width:           1260,
			Height:          900,
			MinWidth:        700,
			MinHeight:       560,
			StateKey:        stateKey,
			BackgroundColor: "#f4f4f6",
			URL:             pageURL,
			Page:            mygo.PageOptions{PreloadScript: preload()},
		})
	})
	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}
