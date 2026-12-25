package main

import "testing"

func TestRoute(t *testing.T) {
	grid := []int{1, 5, 1, 1, 1, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1}
	for _, cost := range []int{6, 10, -1} {
		result, ok := solve(Input{grid})
		if !ok || result.AStar.Cost != cost || result.Dijkstra.Cost != cost {
			t.Fatal(result)
		}
		if cost == 6 {
			grid[4] = 0
		} else {
			grid[1] = 0
		}
	}
	if _, ok := solve(Input{[]int{1}}); ok {
		t.Fatal("short grid")
	}
}
