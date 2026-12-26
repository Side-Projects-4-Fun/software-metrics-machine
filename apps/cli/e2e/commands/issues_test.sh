#!/usr/bin/env bash
set -uo pipefail

source "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/support/bootstrap.sh"

function seed_issues_workspace() {
  local workspace="$1"
  seed_sqlite_issues_fixture "${workspace}"
}

function test_issues_fetch_renders_cached_issues() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues fetch

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains "Fetched 3 issues from Jira"
  assert_smm_success
}

function test_issues_fetch_output_json_renders_cached_issues() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues fetch --output json

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains "KAN-123"
  assert_smm_output_contains "KAN-456"
  assert_smm_output_contains "In Progress"
  assert_smm_output_contains "Done"
  assert_smm_success
}

function test_issues_fetch_comments_with_issue_renders_cached_comments() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues fetch-comments --issue KAN-123

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains "Fetched 2 comments from Jira"
  assert_smm_success
}

function test_issues_fetch_comments_without_issue_renders_cached_comments() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues fetch-comments

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains "fetching all comments can be slow on Jira"
  assert_smm_output_contains "Fetched 3 comments from Jira"
  assert_smm_success
}

function test_issues_fetch_changelog_is_not_a_command() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues fetch-changelog

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains "unknown command"
  assert_smm_failure
}

function test_jira_group_is_removed() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm jira fetch-issues

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains "unknown command"
  assert_smm_failure
}

function test_issues_fetch_from_jira_csv_export() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  mkdir -p "${workspace}/github_acme_widgets"

  cat >"${workspace}/smm_config.json" <<JSON
{
  "projects": [
    {
      "git_provider": "github",
      "github_token": "test-token",
      "github_repository": "acme/widgets",
      "git_repository_location": "${workspace}/repo",
      "issues_provider": "jira-csv",
      "log_level": "DEBUG"
    }
  ]
}
JSON

  cat >"${workspace}/github_acme_widgets/Jira.csv" <<'CSV'
Summary,Issue key,Issue Type,Status,Project key,Assignee,Created,Updated,Resolved,Labels,Labels,Description,Comment
"Fix, checkout",KAN-1,Bug,Done,KAN,Alice,09/Oct/26 12:15 PM,10/Oct/26 09:00 AM,10/Oct/26 09:05 AM,smm,feature,Checkout bug,10/Oct/26 09:05 AM;user-1;Looks good
Slow cart,KAN-2,Task,To Do,KAN,Bob,11/Oct/26 08:00 AM,11/Oct/26 08:00 AM,,smm,,Cart latency,
CSV

  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues fetch --force
  assert_smm_output_contains "Fetched 2 issues from Jira CSV"

  run_smm issues fetch-comments --issue KAN-1
  assert_smm_output_contains "Fetched 1 comments from Jira CSV"

  unset SMM_STORE_DATA_AT
  assert_smm_success
}

function test_issues_filters_save_and_list_across_sections() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm filters save issues-pipeline --section pipelines --start-date 2026-01-01
  run_smm filters save issues-change-request --section change-requests --start-date 2026-01-01

  run_smm filters list
  assert_smm_output_contains "[pipelines] issues-pipeline"
  assert_smm_output_contains "[change-requests] issues-change-request"

  run_smm filters delete issues-pipeline
  run_smm filters delete issues-change-request

  unset SMM_STORE_DATA_AT
  assert_smm_success
}

function test_issues_detect_help_renders_successfully() {
  run_smm issues detect --help
  assert_smm_output_contains "bdd-style"
  assert_smm_output_contains "author-proportion"
  assert_smm_output_contains "spike-proportion"
  assert_smm_output_contains "bug-ratio"
  assert_smm_output_contains "scope-updates"
  assert_smm_output_contains "commit-ticket-linkage"
  assert_smm_success
}

function test_issues_detect_bdd_style_classifies_gherkin_issue() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues detect bdd-style --output json

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains '"matchedCount": 1'
  assert_smm_output_contains '"key": "KAN-123"'
  assert_smm_success
}

function test_issues_detect_author_proportion_reports_author_share() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues detect author-proportion --output json

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains '"topAuthor": "alice"'
  assert_smm_output_contains '"totalTickets": 3'
  assert_smm_success
}

function test_issues_detect_commit_ticket_linkage_reports_linked_commits() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues detect commit-ticket-linkage --output json

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains '"detectorId": "issue-commit-ticket-linkage"'
  assert_smm_output_contains '"totalCommits": 3'
  assert_smm_output_contains '"linkedCommits": 2'
  assert_smm_output_contains '"KAN-123": 1'
  assert_smm_success
}

function test_issues_detect_spike_proportion_reports_spike_share() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues detect spike-proportion --output json

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains '"detectorId": "issue-spike-proportion"'
  assert_smm_output_contains '"matchedCount": 1'
  assert_smm_output_contains '"matchPercent": 33.33'
  assert_smm_output_contains '"spikeTickets": 1'
  assert_smm_output_contains '"key": "KAN-789"'
  assert_smm_success
}

function test_issues_detect_bug_ratio_reports_bug_share() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues detect bug-ratio --output json

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains '"detectorId": "issue-bug-ratio"'
  assert_smm_output_contains '"matchedCount": 1'
  assert_smm_output_contains '"matchPercent": 33.33'
  assert_smm_output_contains '"bugTickets": 1'
  assert_smm_output_contains '"key": "KAN-456"'
  assert_smm_success
}

function test_issues_detect_scope_updates_reports_updated_tickets() {
  local workspace

  workspace="$(create_smm_e2e_workspace)"
  seed_issues_workspace "${workspace}"
  export SMM_STORE_DATA_AT="${workspace}"

  run_smm issues detect scope-updates --output json

  unset SMM_STORE_DATA_AT

  assert_smm_output_contains '"detectorId": "issue-scope-updates"'
  assert_smm_output_contains '"matchedCount": 1'
  assert_smm_output_contains '"matchPercent": 33.33'
  assert_smm_output_contains '"ticketsUpdatedAfterCreation": 1'
  assert_smm_output_contains '"ticketsNotUpdatedAfterCreation": 1'
  assert_smm_output_contains '"unknownUpdateStatusTickets": 1'
  assert_smm_output_contains '"key": "KAN-123"'
  assert_smm_success
}
