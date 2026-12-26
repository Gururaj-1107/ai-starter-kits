# Personal Token Insights

In Dashboard or Continue Project, expand Token Insights. Use anonymous labels such as p1, add-filter, attempt-1. Enter counts from the agent's own usage summary and identify the environment and check suite. Cached input is already included in input. Leave it blank when unknown. Total is input plus output. A retry count adds no extra tokens. Mark an outcome passed only after checking it.

Select a chart bar or Inspect in history. Comparisons require successful runs with matching project, task, model, agent, environment and checks and different methods. Differences are observations, not guaranteed savings. Prompt estimates and the four-mode controlled benchmark remain separate.

Version 1 USAGE_REPORT.json has a runs array. The CSV template gives field order. Use unquoted comma-separated values, simple IDs (letters, digits, dot, underscore, hyphen), whole counts and ISO UTC dates. Import is atomic. Duplicate project/task/session combinations fail. Limits are 500 sessions per browser origin and 512 KiB per import.

Records use the starter-usage IndexedDB database. Export before clearing site data. All users of the browser profile can see them even after logout. Remove individual sessions from history. Never import credentials, transcripts or project source.
