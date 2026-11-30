#!/usr/bin/env bash
# Round 3 (30 Nov): integrator + four streams + video, each starting straight on briefs/round3.md.
set -euo pipefail
root="$(git rev-parse --show-toplevel)"; cd "$root"
video="$HOME/gloss-voice-video"
session=wispr
tmux kill-session -t $session 2>/dev/null || true

common="Read CLAUDE.md, CONTRACT.md and briefs/round3.md (and briefs/round3-landing-copy.md if you are v-wispr)."
first="First merge main into your branch so you start from the latest code."

tmux new-session -d -s $session -n integrator -c "$root" \
  "claude --permission-mode auto '$common You are the integrator for round 3. You own its timeline: everything merged by 21:15 IST, deploy at 21:30 with tools/deploy.sh, live-check / and /app, then tell Sourabh it is ready to record. Merge order v-core, v-web, v-wispr, v-docs; run every check on every merge; drop P2 before the timeline slips. Commit briefs/round3.md, briefs/round3-landing-copy.md and tools/launch-round3.sh by path.'"

tmux new-window -t $session -n v-core -c "$root" \
  "claude --permission-mode auto --worktree v-core '$common You are stream v-core. $first Do the v-core section, P0 first. Update CONTRACT.md before v-web needs the new endpoints. Hand over to the integrator by 20:30 IST.'"

tmux new-window -t $session -n v-web -c "$root" \
  "claude --permission-mode auto --worktree v-web '$common You are stream v-web. $first Do the v-web section, P0 first, then P1. Run the ux-reviewer before handing over. Hand over to the integrator by 21:00 IST.'"

tmux new-window -t $session -n v-wispr -c "$root" \
  "claude --permission-mode auto --worktree v-wispr '$common You are stream v-wispr. $first Do the v-wispr section: the landing rewrite. Only the verified Wispr Flow claims. Run the ux-reviewer before handing over. Hand over to the integrator by 21:00 IST.'"

tmux new-window -t $session -n v-docs -c "$root" \
  "claude --permission-mode auto --worktree v-docs '$common You are stream v-docs. $first Do the v-docs section. Screenshots after the 21:30 deploy.'"

tmux new-window -t $session -n video -c "$video" \
  "claude --permission-mode auto 'Read CLAUDE.md and AMENDMENTS-round3.md, then do the round 3 revision: new opening (scenes 1 to 4), keep the middle, remove the targets, new close. Build against the placeholder now; the real scene 6 recording arrives about 21:50 IST as assets/demo.mp4. Final render by 22:45 IST with the runtime checked under 3:00.'"

tmux select-window -t $session:integrator
tmux attach -t $session
