package main

import "testing"

func TestRunoff(t *testing.T) {
	a := []string{"Chess", "Soccer", "Music"}
	b := []string{"Soccer", "Music", "Chess"}
	c := []string{"Music", "Soccer", "Chess"}
	if tally([][]string{a, b, c}).Outcome != "Tied elimination" {
		t.Fatal("tie")
	}
	r := tally([][]string{a, a, b, b, c})
	if len(r.Rounds) != 2 || r.Outcome != "Soccer wins" {
		t.Fatal(r)
	}
}
