#!/usr/bin/env bash
# Bumps the pinned Docker base image tags (ARG ..._IMAGE_TAG in backend/frontend
# Dockerfiles) to the latest patch release within the same major branch, using the
# bare "-alpine" tag (stable name; unlike "-alpineN.M" its numbered alpine variant
# drifts and disappears as new alpine releases roll in), so known-vulnerable base
# image versions get replaced automatically. Run from recipes-hub/.
set -euo pipefail

update_tag() {
    local dockerfile="$1" arg_name="$2" repo="$3" branch_prefix="$4" branch_regex="$5"

    local current
    current=$(grep -oP "ARG ${arg_name}=\K\S+" "$dockerfile")

    local latest
    latest=$(curl -s "https://hub.docker.com/v2/repositories/library/${repo}/tags?page_size=100&name=${branch_prefix}&ordering=last_updated" \
        | jq -r '.results[].name' \
        | grep -E "^${branch_regex}-alpine\$" \
        | sort -V | tail -n1 || true)

    if [ -z "$latest" ]; then
        echo "No candidate tags found for ${repo} matching ${branch_regex}-alpine; skipping ${dockerfile}."
        return
    fi

    if [ "$latest" != "$current" ]; then
        echo "Bumping ${arg_name} in ${dockerfile}: ${current} -> ${latest}"
        sed -i "s|ARG ${arg_name}=.*|ARG ${arg_name}=${latest}|" "$dockerfile"
    else
        echo "${arg_name} in ${dockerfile} already at latest (${current})"
    fi
}

update_tag "backend/Dockerfile" "NODE_IMAGE_TAG" "node" "22" '22\.[0-9]+\.[0-9]+'
update_tag "frontend/Dockerfile" "NGINX_IMAGE_TAG" "nginx" "1.27" '1\.27\.[0-9]+'
