# Sonar Pass Report

The `sonarqube` tool call failed with the following exact error:

```json
{"status":"Denied","content":{"reason":"the up-front headless network posture did not permit this request; this command names no host, so only a bare `--allow-network` or `[permissions] unattended_network_consent = \"allow\"` stated before the run covers it, if this egress is intended; capability=mcp target=sonarqube/get_project_quality_gate_status risk=medium","permission_denied":true,"guidance":"The `mcp__sonarqube__get_project_quality_gate_status` call was denied. Do not retry the same call or attempt a workaround for the denied access. If the task requires this access, stop and ask the user how to proceed; otherwise explain what is blocked."}}
```
