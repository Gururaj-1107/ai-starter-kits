package main

import "testing"

func TestCup(t *testing.T) {
    path:=t.TempDir()+"/cup.db"
    db,err:=open(path)
    if err!=nil { t.Fatal(err) }
    if register(db,[]string{"A","a"})==nil || register(db,[]string{"A","B","C"})==nil { t.Fatal("invalid draw") }
    if err=register(db,[]string{"A","B","C","D"});err!=nil { t.Fatal(err) }
    if record(db,1,"D")==nil || record(db,1,"A")!=nil || record(db,1,"B")==nil { t.Fatal("winner") }
    if record(db,2,"D")!=nil { t.Fatal("advance") }
    db.Close()
    db,err=open(path)
    if err!=nil { t.Fatal(err) }
    defer db.Close()
    if record(db,3,"B")==nil || record(db,3,"D")!=nil { t.Fatal("final") }
    var count int
    if db.QueryRow("SELECT count(*) FROM matches").Scan(&count)!=nil || count!=3 { t.Fatal("extra round") }
}
