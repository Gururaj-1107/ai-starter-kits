package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
)

func inventory(root string) (map[string]string, error) {
	info, err := os.Lstat(root)
	if err != nil || !info.IsDir() {
		return nil, fmt.Errorf("expected a directory: %s", root)
	}

	entries := map[string]string{}
	err = filepath.WalkDir(root, func(path string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() {
			return nil
		}
		if !entry.Type().IsRegular() {
			return fmt.Errorf("unsupported file: %s", path)
		}
		file, err := os.Open(path)
		if err != nil {
			return err
		}
		defer file.Close()
		hash := sha256.New()
		if _, err := io.Copy(hash, file); err != nil {
			return err
		}
		name, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		entries[filepath.ToSlash(name)] = hex.EncodeToString(hash.Sum(nil))
		return nil
	})
	return entries, err
}

func verify(actual map[string]string, path string) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	var expected map[string]string
	if err := json.Unmarshal(data, &expected); err != nil {
		return err
	}
	if expected == nil {
		return fmt.Errorf("expected a JSON object")
	}
	differences := 0
	for name, digest := range expected {
		if value, ok := actual[name]; !ok {
			fmt.Fprintln(os.Stderr, "missing:", name)
			differences++
		} else if value != digest {
			fmt.Fprintln(os.Stderr, "changed:", name)
			differences++
		}
	}
	for name := range actual {
		if _, ok := expected[name]; !ok {
			fmt.Fprintln(os.Stderr, "unexpected:", name)
			differences++
		}
	}
	if differences > 0 {
		return fmt.Errorf("%d release differences", differences)
	}
	fmt.Println("All release files match.")
	return nil
}

func run(args []string) error {
	if len(args) != 3 || (args[0] != "create" && args[0] != "verify") {
		return fmt.Errorf("usage: verifier create|verify DIRECTORY MANIFEST.json")
	}
	root, err := filepath.Abs(args[1])
	if err != nil {
		return err
	}
	manifest, err := filepath.Abs(args[2])
	if err != nil {
		return err
	}
	if relative, err := filepath.Rel(root, manifest); err == nil && filepath.IsLocal(relative) {
		return fmt.Errorf("keep the manifest outside the release directory")
	}
	actual, err := inventory(root)
	if err != nil {
		return err
	}
	if args[0] == "verify" {
		return verify(actual, manifest)
	}
	data, err := json.MarshalIndent(actual, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(manifest, data, 0644)
}

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
