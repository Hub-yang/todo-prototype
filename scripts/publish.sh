#!/usr/bin/env bash
# 仅供受保护的 main 发布作业调用。服务器只接受四种固定指令。
set -euo pipefail
umask 077

fail() { echo "$1" >&2; exit 1; }
version_pattern='^[0-9a-f]{40}-[1-9][0-9]{0,19}-[0-9a-f]{64}$'
[[ $GITHUB_REPOSITORY == Hub-yang/todo-prototype && $GITHUB_REF == refs/heads/main &&
   $GITHUB_REF_PROTECTED == true && $GITHUB_RUN_ATTEMPT == 1 && $GITHUB_SHA =~ ^[0-9a-f]{40}$ ]] ||
  fail '必须是本站受保护 main 的首次运行'
[[ $VERSION =~ $version_pattern ]] || fail '版本号无效'
case "$GITHUB_EVENT_NAME:$OPERATION" in
  workflow_dispatch:prepare|push:auto)
    [[ $VERSION == "$GITHUB_SHA-$GITHUB_RUN_ID-"* && $DIGEST =~ ^[0-9a-f]{64}$ ]] ||
      fail '候选与本次构建不符' ;;
  workflow_dispatch:publish) [[ $VERSION == "$GITHUB_SHA-"* ]] || fail '候选提交已过期' ;;
  workflow_dispatch:rollback) ;;
  *) fail '操作不允许' ;;
esac

port=${PROTO_SSH_PORT:-22}
[[ $PROTO_SSH_HOST =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ &&
   $PROTO_SSH_USER =~ ^[a-z_][a-z0-9_-]*$ && $PROTO_SSH_USER != root &&
   $port =~ ^[1-9][0-9]{0,4}$ && $port -le 65535 &&
   -n $PROTO_KNOWN_HOSTS && -n $PROTO_SSH_KEY ]] || fail '缺少本站 SSH 配置或身份不允许'

# 不把部署密钥传给子进程。只为各自的命令提供所需凭据。
export -n PROTO_SSH_KEY PROTO_KNOWN_HOSTS PROTO_PACK_KEY GH_TOKEN
work=$(mktemp -d "$RUNNER_TEMP/proto-transfer.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
printf '%s\n' "$PROTO_SSH_KEY" > "$work/id"
printf '%s\n' "$PROTO_KNOWN_HOSTS" > "$work/hosts"
unset PROTO_SSH_KEY PROTO_KNOWN_HOSTS

remote() {
  ssh -F /dev/null -T -i "$work/id" -p "$port" \
    -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=10 \
    -o StrictHostKeyChecking=yes -o GlobalKnownHostsFile=/dev/null \
    -o "UserKnownHostsFile=$work/hosts" "$PROTO_SSH_USER@$PROTO_SSH_HOST" "$1"
}

check_main() {
  local head
  head=$(GH_TOKEN="$GH_TOKEN" gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq .object.sha)
  [[ $head == "$GITHUB_SHA" ]] || fail '远端 main 已变化，本次操作已停止'
}

if [[ $OPERATION == prepare || $OPERATION == auto ]]; then
  printf '%s\n' "$PROTO_PACK_KEY" > "$work/pack.key"
  openssl cms -decrypt -binary -inform DER -in "$RUNNER_TEMP/handoff/proto.cms" \
    -inkey "$work/pack.key" -out "$work/proto.tar"
  [[ $(sha256sum "$work/proto.tar" | cut -d' ' -f1) == "$DIGEST" ]] || fail '传输包摘要不符'
fi
unset PROTO_PACK_KEY

check_main
active=$(remote status)
[[ $active == maintenance || $active =~ $version_pattern ]] || fail '无法确认在役版本'
if [[ $OPERATION == auto ]]; then
  # 不能把未曾发布的混合改动夹带到下一次普通应用推送中。
  [[ $active != maintenance ]] || fail '首发必须手动确认'
  kind=$(python3 -B .github/scripts/classify_changes.py "${active%%-*}" "$GITHUB_SHA")
  [[ $kind == app ]] || fail '相对在役版的差异需要手动复核'
fi
if [[ $OPERATION == prepare || $OPERATION == auto ]]; then
  remote "prepare $VERSION $active $DIGEST" < "$work/proto.tar"
  echo "已准备版本 $VERSION"
  if [[ $OPERATION == prepare ]]; then exit 0; fi
fi

check_main
if [[ $OPERATION == rollback ]]; then
  [[ $active == "$VERSION" ]] || fail '待撤版本已变化'
  remote "rollback $VERSION"
else
  remote "publish $VERSION $active"
fi
