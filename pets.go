package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"

	"github.com/egoist/mygo"
)

const petFileLimit = 48 << 20

// PetLibrary reads a user-selected local JSON file and remembers its path.
type PetLibrary struct{}

type petSourceConfig struct {
	Path string `json:"path"`
}

// PetSourceStat describes the remembered export without reading it.
type PetSourceStat struct {
	Path     string `json:"path"`
	Exists   bool   `json:"exists"`
	Modified int64  `json:"modified"`
	Size     int64  `json:"size"`
}

// PetSnapshot is the export as written, plus the file metadata the page
// needs to decide whether to refresh. Data keeps every field of the file.
type PetSnapshot struct {
	Path     string          `json:"path"`
	Modified int64           `json:"modified"`
	Size     int64           `json:"size"`
	Total    int             `json:"total"`
	Unique   int             `json:"unique"`
	Data     json.RawMessage `json:"data"`
	// Keep large hero IDs exact across the JavaScript bridge, in pet order.
	HeroIDs []string `json:"heroIds"`
}

func petSourceFile() (string, error) {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return "", fmt.Errorf("无法找到本机数据目录")
	}
	return filepath.Join(local, "KiboBox", "pets-source.json"), nil
}

// petCacheFile 保存最近一次成功读取的快照，文件丢失时用它兜底。
// 放 Go 侧而不是 localStorage：1MB+ 的仓库对象写浏览器存储会卡顿，还会挤占配额。
var petCacheMu sync.Mutex

type petCachePayload struct {
	Path     string          `json:"path"`
	Modified int64           `json:"modified"`
	Size     int64           `json:"size"`
	Data     json.RawMessage `json:"data"`
}

func petCacheFile() (string, error) {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return "", fmt.Errorf("无法找到本机数据目录")
	}
	return filepath.Join(local, "KiboBox", "pets-cache.json"), nil
}

func savePetCacheAsync(path string, modified, size int64, raw []byte) {
	copied := make([]byte, len(raw))
	copy(copied, raw)
	go func() {
		file, err := petCacheFile()
		if err != nil {
			return
		}
		payload, err := json.Marshal(petCachePayload{
			Path:     path,
			Modified: modified,
			Size:     size,
			Data:     json.RawMessage(copied),
		})
		if err != nil {
			return
		}
		petCacheMu.Lock()
		defer petCacheMu.Unlock()
		if err := os.MkdirAll(filepath.Dir(file), 0700); err != nil {
			return
		}
		tmp := file + ".tmp"
		if err := os.WriteFile(tmp, payload, 0600); err != nil {
			return
		}
		_ = os.Rename(tmp, file)
	}()
}

func parsePetSnapshot(path string, modified, size int64, raw []byte) (PetSnapshot, error) {
	var payload struct {
		Schema    int `json:"schema"`
		TotalPets int `json:"total_pets"`
		Unique    int `json:"unique_species"`
		Pets      []struct {
			HeroID json.RawMessage `json:"hero_id"`
		} `json:"pets"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return PetSnapshot{}, fmt.Errorf("不是有效的 JSON：%w", err)
	}
	if len(payload.Pets) == 0 {
		return PetSnapshot{}, fmt.Errorf("文件里没有奇波记录，请选择包含奇波数据的 JSON 文件")
	}
	total := payload.TotalPets
	if total <= 0 {
		total = len(payload.Pets)
	}
	heroIDs := make([]string, len(payload.Pets))
	for i, pet := range payload.Pets {
		id := strings.Trim(string(pet.HeroID), "\"")
		if _, err := strconv.ParseUint(id, 10, 64); err == nil {
			heroIDs[i] = id
		}
	}
	return PetSnapshot{
		Path:     path,
		Modified: modified,
		Size:     size,
		Total:    total,
		Unique:   payload.Unique,
		Data:     json.RawMessage(raw),
		HeroIDs:  heroIDs,
	}, nil
}

func readPetConfig() (string, error) {
	path, err := petSourceFile()
	if err != nil {
		return "", err
	}
	raw, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		// Migrate the data source remembered by the pre-rename build.
		if local := os.Getenv("LOCALAPPDATA"); local != "" {
			raw, err = os.ReadFile(filepath.Join(local, "KiboSelector", "pets-source.json"))
		}
	}
	if os.IsNotExist(err) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	var config petSourceConfig
	if json.Unmarshal(raw, &config) != nil {
		return "", nil
	}
	return strings.TrimSpace(config.Path), nil
}

func writePetConfig(path string) error {
	file, err := petSourceFile()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(file), 0700); err != nil {
		return err
	}
	payload, err := json.Marshal(petSourceConfig{Path: path})
	if err != nil {
		return err
	}
	return os.WriteFile(file, payload, 0600)
}

func statPetFile(path string) (PetSourceStat, error) {
	stat := PetSourceStat{Path: path}
	if path == "" {
		return stat, nil
	}
	info, err := os.Stat(path)
	if os.IsNotExist(err) {
		return stat, nil
	}
	if err != nil {
		return stat, err
	}
	stat.Exists = true
	stat.Modified = info.ModTime().UnixMilli()
	stat.Size = info.Size()
	return stat, nil
}

// Current reports the remembered export path and whether it still exists.
func (PetLibrary) Current() (PetSourceStat, error) {
	path, err := readPetConfig()
	if err != nil {
		return PetSourceStat{}, err
	}
	return statPetFile(path)
}

// Choose asks for the export file and remembers the answer. It returns ""
// when the dialog is dismissed.
func (PetLibrary) Choose(ctx context.Context) (string, error) {
	current, err := readPetConfig()
	if err != nil {
		return "", err
	}
	paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
		Parent:      mygo.CallerWindow(ctx),
		Title:       "选择奇波数据",
		ButtonLabel: "读取",
		Message:     "选择要导入的奇波 JSON 文件",
		DefaultPath: current,
		Filters:     []mygo.FileFilter{{Name: "奇波数据", Extensions: []string{"json"}}},
	})
	if err != nil {
		return "", err
	}
	if len(paths) == 0 {
		return "", nil
	}
	chosen := paths[0]
	if err := writePetConfig(chosen); err != nil {
		return chosen, fmt.Errorf("已选择，但无法保存路径：%w", err)
	}
	return chosen, nil
}

// Load reads the export and returns it unchanged. An empty path means the
// remembered one.
func (PetLibrary) Load(path string) (PetSnapshot, error) {
	if strings.TrimSpace(path) == "" {
		saved, err := readPetConfig()
		if err != nil {
			return PetSnapshot{}, err
		}
		path = saved
	}
	if path == "" {
		return PetSnapshot{}, fmt.Errorf("还没有选择奇波数据文件")
	}
	info, err := os.Stat(path)
	if os.IsNotExist(err) {
		return PetSnapshot{}, fmt.Errorf("找不到文件：%s", path)
	}
	if err != nil {
		return PetSnapshot{}, err
	}
	if info.Size() > petFileLimit {
		return PetSnapshot{}, fmt.Errorf("文件过大，可能不是奇波数据：%s", filepath.Base(path))
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return PetSnapshot{}, err
	}
	modified := info.ModTime().UnixMilli()
	size := info.Size()
	snapshot, err := parsePetSnapshot(path, modified, size, raw)
	if err != nil {
		return PetSnapshot{}, err
	}
	savePetCacheAsync(path, modified, size, raw)
	return snapshot, nil
}

// LoadCache returns the last valid snapshot stored in LOCALAPPDATA, or an
// empty snapshot when nothing usable has been cached yet.
func (PetLibrary) LoadCache() (PetSnapshot, error) {
	file, err := petCacheFile()
	if err != nil {
		return PetSnapshot{}, nil
	}
	petCacheMu.Lock()
	raw, err := os.ReadFile(file)
	petCacheMu.Unlock()
	if err != nil {
		return PetSnapshot{}, nil
	}
	var cached petCachePayload
	if err := json.Unmarshal(raw, &cached); err != nil || len(cached.Data) == 0 {
		return PetSnapshot{}, nil
	}
	snapshot, err := parsePetSnapshot(cached.Path, cached.Modified, cached.Size, cached.Data)
	if err != nil {
		return PetSnapshot{}, nil
	}
	return snapshot, nil
}

// Forget drops the remembered path.
func (PetLibrary) Forget() error {
	file, err := petSourceFile()
	if err != nil {
		return err
	}
	if err := os.Remove(file); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}
