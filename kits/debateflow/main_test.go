package main

import "testing"

func TestTournament(t *testing.T) {
	db := open(":memory:")
	defer db.Close()
	for _, name := range []string{"A", "B", "C", "D"} {
		if _, e := pair(db, Entry{Action: "register", Team: name}); e != nil {
			t.Fatal(e)
		}
	}
	table, e := pair(db, Entry{Action: "schedule"})
	if e != nil || len(table.Matches) != 6 {
		t.Fatal(table, e)
	}
	seen := map[string]bool{}
	for _, m := range table.Matches {
		if seen[m.A+m.B] || seen[m.B+m.A] || m.A == m.B {
			t.Fatal(m)
		}
		seen[m.A+m.B] = true
	}
	vote := Entry{Action: "judge", ID: 1, Winner: "A"}
	if table, e = pair(db, vote); e != nil || table.Wins["A"] != 1 {
		t.Fatal(e)
	}
	if _, e = pair(db, vote); e == nil {
		t.Fatal("duplicate ballot")
	}
}
