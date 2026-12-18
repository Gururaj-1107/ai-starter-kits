package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestInventoryChanges(t *testing.T) {
	root := t.TempDir()
	file := filepath.Join(root, "release.txt")
	manifest := filepath.Join(t.TempDir(), "digest.json")
	update := func(name, content string) {
		t.Helper()
		if err := os.WriteFile(name, []byte(content), 0644); err != nil {
			t.Fatal(err)
		}
	}
	update(file, "first")
	if err := run([]string{"create", root, manifest}); err != nil {
		t.Fatal(err)
	}
	check := func() error { return run([]string{"verify", root, manifest}) }
	if err := check(); err != nil {
		t.Fatal(err)
	}
	update(file, "changed")
	if check() == nil {
		t.Fatal("accepted changed content")
	}
	if err := os.Remove(file); err != nil {
		t.Fatal(err)
	}
	if check() == nil {
		t.Fatal("accepted missing file")
	}
	update(file, "first")
	update(filepath.Join(root, "extra"), "extra")
	if check() == nil {
		t.Fatal("accepted unexpected file")
	}
}
