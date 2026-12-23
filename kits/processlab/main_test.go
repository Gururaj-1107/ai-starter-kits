package main

import "testing"

func TestAlgorithms(t *testing.T) {
	for algo, w := range map[string]float64{"FCFS": 3, "SJF": 1, "RR": 2} {
		r, ok := schedule(Input{"A 6\nB 2", algo, 1})
		if !ok || r.Wait != w {
			t.Fatal(r)
		}
	}
	if _, ok := schedule(Input{"A 1\nA 2", "RR", 1}); ok {
		t.Fatal("duplicate")
	}
}
