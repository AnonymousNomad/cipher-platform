# Cipher security boundary battery - 2026-12-05T00:04:35.398Z

- Verdict: **PASS_SECURITY_BOUNDARY** (0 failed checks)
- Isolated daemon on port 8797; scratch home `L:\CipherScratch\security-boundary-2026-12-05T00-04-34-879Z`
- Injected `HttpAccess` with a fixture operator token: no token file created, read or written
- Routes parsed from src/server.mjs: 149
- Production ports 8741/8788 contacted: **no**; external origins: 0

| Check | Result |
| --- | --- |
| `every_route_refuses_unauthenticated` | PASS |
| `same_device_bootstrap_grants_a_session` | PASS |
| `a_request_without_sec_fetch_headers_does_not_bootstrap` | PASS |
| `session_endpoint_reports_operator_and_csrf` | PASS |
| `a_forged_session_cookie_is_refused` | PASS |
| `the_fixture_native_bearer_authenticates` | PASS |
| `an_invalid_authorization_header_never_falls_back_to_a_cookie` | PASS |
| `a_post_without_a_csrf_token_is_refused` | PASS |
| `a_post_with_a_wrong_csrf_token_is_refused` | PASS |
| `a_post_with_the_real_csrf_token_is_accepted_and_writes` | PASS |
| `a_cross_site_origin_header_is_refused` | PASS |
| `a_foreign_host_header_is_refused` | PASS |
| `the_daemons_own_origin_is_accepted` | PASS |
| `head_and_options_cannot_reach_a_mutating_handler` | PASS |
| `every_response_carries_the_security_headers` | PASS |
| `no_traversal_attempt_serves_a_file_outside_the_ui_root` | PASS |
| `the_real_ui_document_is_still_served` | PASS |
| `a_body_over_the_limit_is_refused` | PASS |
| `a_body_over_the_discard_limit_is_refused_or_reset` | PASS |
| `a_non_json_content_type_is_refused` | PASS |
| `invalid_json_is_refused` | PASS |
| `a_json_array_body_is_refused` | PASS |
| `a_guest_can_read_chat_history` | PASS |
| `a_guest_can_post_chat` | PASS |
| `a_guest_post_without_csrf_is_refused` | PASS |
| `a_guest_is_denied_every_other_route` | PASS |
| `a_wrong_method_on_api_authority_is_not_reported_as_success` | PASS |
| `production_never_contacted` | PASS |
| `no_external_egress` | PASS |

