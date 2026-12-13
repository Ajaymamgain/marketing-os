export const mcpExamples = {
  cursor: `{
  "mcpServers": {
    "dual-motion": {
      "url": "${location.origin}/mcp",
      "headers": { "Authorization": "Bearer <agent-session-token>" }
    }
  }
}`,
  claude: `// Use your client's Streamable HTTP MCP connection.
// Server: ${location.origin}/mcp
// Authentication: a tenant-scoped agent session token
// Tools: dm_workspace, dm_inspect, dm_act
// Obtain a short-lived agent session through workspace authentication.`,
  python: `# Authenticated product API. Install requests before running.
import os
import requests

response = requests.get(
    "${location.origin}/v1/demand-units",
    headers={"Authorization": "Bearer " + os.environ["DUAL_MOTION_AGENT_TOKEN"]},
    timeout=30,
)
response.raise_for_status()
units = response.json()`,
  curl: `# Use an authenticated agent session token from the current workspace.
curl ${location.origin}/v1/demand-units   -H "Authorization: Bearer $DUAL_MOTION_AGENT_TOKEN"`,
};
