package main

import (
 "net/http/httptest"
 "strings"
 "testing"
)

func TestReceiver(t *testing.T){
 h:=receiver()
 for _,body:=range []string{"invalid",strings.Repeat("1",16385),"{\"ok\":true}"}{
  w:=httptest.NewRecorder()
  r:=httptest.NewRequest("POST","/receive",strings.NewReader(body))
  r.Header.Set("Authorization","do-not-store")
  r.Header.Set("Content-Type","application/json")
  h.ServeHTTP(w,r)
  if (w.Code==201)!=(body[0]=='{'){t.Fatal(w.Code)}
 }
 w:=httptest.NewRecorder()
 h.ServeHTTP(w,httptest.NewRequest("GET","/events",nil))
 if strings.Contains(w.Body.String(),"do-not-store") || !strings.Contains(w.Body.String(),"\"ok\":true"){t.Fatal(w.Body.String())}
}
