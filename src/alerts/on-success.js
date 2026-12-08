// Workflow step (if: success()): closes the workflow-level alert "task-<TASK>" opened by on-failure.js
// and sends "✅ Theek ho gaya" once. Needed for workflows whose scripts record under other task names.
import { resolve } from '../lib/alerts.js';

const task = process.env.TASK;
if (task) await resolve(`task-${task}`);
