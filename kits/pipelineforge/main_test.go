package main

import "testing"

func TestSchedule(t *testing.T) {
	s, ok := schedule(Input{"deploy 2 test lint\nbuild 4\ntest 6 build\nlint 1 build"})
	if !ok || s.Minutes != 12 || s.Path != "build → test → deploy" || len(s.Steps) != 4 {
		t.Fatal(s)
	}
	for _, invalid := range []string{"", "bad 0", "bad 1 unknown", "a 2 b\nb 1 a", "a 1\na 2", "a 1 a", "x -1"} {
		if _, ok := schedule(Input{invalid}); ok {
			t.Fatal(invalid)
		}
	}
}
