package main
import ("os";"testing";"path/filepath")
func TestChangedAndMissing(t *testing.T){
 root:=t.TempDir(); file:=filepath.Join(root,"release.txt"); manifest:=filepath.Join(t.TempDir(),"digest.json")
 if err:=os.WriteFile(file,[]byte("first"),0644);err!=nil{t.Fatal(err)}
 if err:=run([]string{"create",root,manifest});err!=nil{t.Fatal(err)}
 check:=func()error{return run([]string{"verify",root,manifest})}
 if err:=check();err!=nil{t.Fatal(err)}
 if err:=os.WriteFile(file,[]byte("changed"),0644);err!=nil{t.Fatal(err)}
 if check()==nil{t.Fatal("accepted changed content")}
 if err:=os.Remove(file);err!=nil{t.Fatal(err)}
 if check()==nil{t.Fatal("accepted missing file")}
}
