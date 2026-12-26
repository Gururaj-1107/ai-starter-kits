package main

import "testing"

func TestConcurrentReservations(t *testing.T) {
	db := open(":memory:")
	defer db.Close()
	m := Meeting{Room: "Atlas", Title: "Plan", Day: "2026-12-04", Start: "10:00", End: "11:00"}
	done := make(chan error, 2)
	for i := 0; i < 2; i++ {
		go func() { done <- reserve(db, m) }()
	}
	if (<-done == nil) == (<-done == nil) {
		t.Fatal("one booking must win")
	}
	m.Start = "10:30"
	if reserve(db, m) == nil {
		t.Fatal("overlap accepted")
	}
	m.Start, m.End = "11:00", "12:00"
	if err := reserve(db, m); err != nil {
		t.Fatal(err)
	}
}
