# Controlled forum evidence

RateMatrix.java drives the candidate's actual Spring filter with mock servlet requests. Every row in rate-matrix.csv records an independent fresh process-local budget, the number admitted, and the status and Retry-After of the next request. The distributed cases vary both handle and peer. Login simulates an authentication failure downstream. See the guest evidence for real TLS, password hashing, persistence and latency. The synthetic filter trial does not measure throughput.

To repeat with Java 25 and the project's resolved test dependencies, run from the repository root in PowerShell:

```powershell
Push-Location backend
try {
    .\mvnw.cmd test-compile dependency:build-classpath "-Dmdep.includeScope=test" "-Dmdep.outputFile=target/rate-classpath.txt"
    if ($LASTEXITCODE) { throw 'Maven failed' }
    $deps = (Get-Content -Raw target/rate-classpath.txt).Trim()
    $out = New-Item -ItemType Directory -Force target/rate-evidence
    $cp = "$($out.FullName);target/classes;$deps"
    javac -proc:none -classpath "$cp" -d "$($out.FullName)" ../docs/evidence/controlled/RateMatrix.java
    if ($LASTEXITCODE) { throw 'Compilation failed' }
    java -Xmx96m -classpath "$cp" io.github.kathejin.community.identity.RateMatrix
    if ($LASTEXITCODE) { throw 'Rate contract failed' }
} finally { Pop-Location }
```
