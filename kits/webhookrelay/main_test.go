package main

import "testing"

func TestRetry(t *testing.T) {
	db := open(":memory:")
	defer db.Close()
	if valid("oops") {
		t.Fatal("bad payload accepted")
	}
	if err := enqueue(db, Job{Text: `{"topic":"paid","payload":{}}`, Delay: 5, Limit: 2, Failures: 2}, 10); err != nil {
		t.Fatal(err)
	}
	for _, x := range []struct {
		tick  int64
		state string
	}{{14, "Waiting"}, {15, "Waiting"}, {18, "Failed"}, {19, "Delivered · HTTP 200"}} {
		if x.tick == 19 {
			if err := enqueue(db, Job{ID: 1}, 19); err != nil {
				t.Fatal(err)
			}
		}
		if err := retry(db, x.tick); err != nil {
			t.Fatal(err)
		}
		var actual string
		db.QueryRow("SELECT state FROM jobs ORDER BY id DESC LIMIT 1").Scan(&actual)
		if actual != x.state {
			t.Fatal(actual)
		}
	}
}
