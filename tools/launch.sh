#!/usr/bin/env bash
# Start the integrator and the four streams in tmux session "wispr", each stream in its own worktree.
set -euo pipefail
root="$(git rev-parse --show-toplevel)"; cd "$root"
session=wispr
tmux has-session -t $session 2>/dev/null || tmux new-session -d -s $session -n integrator -c "$root" \
  "claude --permission-mode auto 'Read briefs/integrator.md, CLAUDE.md and CONTRACT.md, then act as the integrator.'"
for s in v-core v-web v-wispr v-docs; do
  tmux new-window -t $session -n $s -c "$root" \
    "claude --permission-mode auto --worktree $s 'Read briefs/$s.md, CLAUDE.md, BRIEF.md and CONTRACT.md, then follow the brief. You are stream $s.'"
done
tmux attach -t $session
