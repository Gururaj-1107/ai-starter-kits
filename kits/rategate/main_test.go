package main

import "testing"

func TestBurst(t *testing.T) {
	db := open(":memory:")
	defer db.Close()
	b := Burst{"app", 3, 60, 0, 5}
	for _, step := range []int64{0, 59, 1} {
		b.Advance = step
		if err := burst(db, b); err != nil {
			t.Fatal(err)
		}
	}
	var a, d int
	if err := db.QueryRow("SELECT accepted,denied FROM clients").Scan(&a, &d); err != nil || a != 6 || d != 9 {
		t.Fatal(err, a, d)
	}
	b.Limit = 8
	if burst(db, b) == nil {
		t.Fatal("changed client quota")
	}
}
