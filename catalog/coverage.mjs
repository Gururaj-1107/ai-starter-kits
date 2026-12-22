// Shared by the browser and both exported verifiers. Use regex syntax common to JS and Python.
export const ignored=/(?:^|\/)(?:\.env[^/]*|\.git|\.ssh|\.aws|\.npmrc|\.netrc|node_modules|\.venv|__pycache__|target|dist|build|coverage|data|\.next|\.verify)(?:\/|$)|(?:^|[\/._-])(?:credentials?|secrets?|tokens?|passwords?|id_rsa|id_ed25519)(?:[\/._-]|$)|\.(?:duckdb|parquet|class|db|sqlite3?|pem|key|p12|pfx)(?:-(?:wal|shm|journal))?$/i;
export const source=/\.(?:[cm]?[jt]sx?|py|go|java|css|html|sql|tsx?|toml|mod|sum|xml|properties|ya?ml|csv)$|(?:^|\/)(?:Dockerfile|requirements[^/]*\.txt|package(?:-lock)?\.json|tsconfig[^/]*\.json|\.nvmrc)$/i;
export const covered=p=>!ignored.test(p)&&source.test(p);
