package main

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestPetLibraryPreservesHeroIDs(t *testing.T) {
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
