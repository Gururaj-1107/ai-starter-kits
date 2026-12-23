package main

import "testing"

func TestReplay(t *testing.T) {
	result, ok := simulate(Input{"A B A C A", 2, 10})
	if !ok || result.LRU.Hits != 2 || result.FIFO.Hits != 1 || result.FIFO.Misses != 4 {
		t.Fatal(result)
	}
	for _, lru := range []bool{true, false} {
		if got := replay(Input{"A A A", 1, 2}, lru); got.Hits != 1 {
			t.Fatal(got)
		}
	}
	for _, in := range []Input{{" ", 2, 2}, {"A", 0, 2}, {"B", 2, -1}} {
		if _, ok := simulate(in); ok {
			t.Fatal(in)
		}
	}
}
