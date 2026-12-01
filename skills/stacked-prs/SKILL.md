---
name: stacked-prs
description: Use when one change depends on another and the pull requests must be reviewed and merged in order.
---

# Stacked pull requests

A stack is a chain of small pull requests where each builds on the one below it, so a big change is reviewed in pieces and merged in sequence. GitHub now has a native stacked pull request feature, used through the `gh stack` extension. Mason has no access to it yet, so this skill starts with a check and falls back to a plain-git stack. Agents open every pull request in a stack as a draft. The human reviews and merges, bottom first.

1. **Check access before you start.** Look for the feature on the repo (the pull request page shows a stack, or `gh stack --help` runs). The GitHub docs describe it as a preview, and the sources disagree on how wide that preview is. It needs gh 2.90 or later and all branches in one repo. If it is not available, use the fallback in step 4.
2. **Only stack when work really depends.** Use blocked-by on the issues (see github-issue-contract) to show the order. Independent issues get independent pull requests off `main`. A stack of three or four small pull requests beats one large one.
3. **One agent per stack, one branch per layer.** Each layer is its own branch and its own draft pull request, with its own tests. The base of layer 1 is `main`. The base of each later layer is the branch below it. Two agents never share a layer.
4. **Fallback without the feature.** Open layer 1 as a draft against `main` with `gh pr create --draft --base main`. Open layer 2 as a draft with `--base <layer-1-branch>`, and so on. After a lower layer merges, retarget the next one with `gh pr edit <n> --base main`. If the lower layer was squash merged, rebase the next branch onto `main` first (`git rebase --onto main <old-layer-1-branch>`), because its history still contains the old commits.
5. **Review and merge from the bottom.** The human reviews each layer. A draft is builder output whose approach has not yet received final human approval. Marking it ready means the human approves the approach and begins final human review; an automatic reviewer may already have reviewed the draft, while an on-demand reviewer may start at this point (see multi-agent-workflow). Merge the bottom layer first, then the next. With the native feature, merging the top pull request merges the whole stack, so review every layer before you do that.
6. **Keep the history readable.** Choose squash merge or merge commit for the repo and use it for every layer, so the history looks the same. Record the choice in `AGENTS.md`.
7. **Log it.** Note the stack, its layers and any retargeting in the ledger (see ai-ledger-handoff).

Example stack for one feature:

```text
main
 └─ agent/issue-41-staging-model     PR #50 (draft, base main)
     └─ agent/issue-42-restage-flow  PR #51 (draft, base agent/issue-41-staging-model)
         └─ agent/issue-43-restage-ui PR #52 (draft, base agent/issue-42-restage-flow)
```

> TODO (Mason): a line in your own words for this skill. Do not invent it.

TODO (Mason): confirm whether you have access to stacked pull requests, and its current status. The sources disagree on whether it is private or public preview. Do not invent it.

TODO (Mason): add the exact `gh stack` commands once you can try them. They were not verified, so none are listed above. Do not invent them.

TODO (Mason): the instructor's dashboard merges stacks in order, but how it does that is not explained in the notes. Do not assume it is a one-click GitHub feature.
