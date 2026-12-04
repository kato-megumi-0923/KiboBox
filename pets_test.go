package main

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestPetLibraryPreservesHeroIDs(t *testing.T) {
	// Keep the test from overwriting the real %LOCALAPPDATA%\KiboBox\pets-cache.json.
	t.Setenv("LOCALAPPDATA", "")
	path := filepath.Join(t.TempDir(), "pets.json")
	const export = `{"pets":[{"hero_id":72057600130741467},{"hero_id":"72057647375381723"},{"hero_id":0},{}]}`
	if err := os.WriteFile(path, []byte(export), 0600); err != nil {
		t.Fatal(err)
	}
	snapshot, err := (PetLibrary{}).Load(path)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"72057600130741467", "72057647375381723", "0", ""}
	if !reflect.DeepEqual(snapshot.HeroIDs, want) {
		t.Fatalf("hero IDs = %v, want %v", snapshot.HeroIDs, want)
	}
	if string(snapshot.Data) != export {
		t.Fatal("snapshot data differs from the original export")
	}
}

func TestPetConfigUsesBoxDirAndFallsBack(t *testing.T) {
	local := t.TempDir()
	t.Setenv("LOCALAPPDATA", local)
	legacy := filepath.Join(local, "KiboSelector")
	if err := os.MkdirAll(legacy, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(legacy, "pets-source.json"), []byte(`{"path":"D:/old.json"}`), 0600); err != nil {
		t.Fatal(err)
	}
	got, err := readPetConfig()
	if err != nil {
		t.Fatal(err)
	}
	if got != "D:/old.json" {
		t.Fatalf("legacy config = %q", got)
	}
	if err := writePetConfig("D:/new.json"); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(local, "KiboBox", "pets-source.json")); err != nil {
		t.Fatalf("new config not written: %v", err)
	}
	got, err = readPetConfig()
	if err != nil || got != "D:/new.json" {
		t.Fatalf("box config = %q, %v", got, err)
	}
}
