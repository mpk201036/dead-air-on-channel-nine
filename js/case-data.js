/*
 * Dead Air on Channel Nine - case data (generated; do not edit)
 * The one case file read by both check.py and the browser room, so they always agree.
 * Answers are stored only as salted hashes.
 */
window.C9_CASE = {
 "room": "dead-air-on-channel-nine",
 "version": 1,
 "salt": "c9-glasswater-0147:",
 "max_bytes": 65536,
 "id_pattern": "\\b(RUN|EV|SP|DRAFT|AIR|POL|REQ|WX|MIC|LINE|DECK)\\W*0*(\\d{1,4})\\b",
 "id_width": {
  "POL": 2
 },
 "finding_path": "work/finding.json",
 "trail_path": "work/run.jsonl",
 "events_path": "evidence/events.jsonl",
 "trail": {
  "key": "trail",
  "label": "Run trail (work/run.jsonl)",
  "hash": "dafcea789f917ab09bc7ad79",
  "missing": "work/run.jsonl not found. Extract the held draft's run there (see: python3 check.py --hint 1).",
  "empty": "work/run.jsonl is empty. Did your filter match anything? Check the run ID you typed.",
  "not_json": "Line {line} of work/run.jsonl is not JSON. Write one event per line, for example with jq -c.",
  "not_event": "Each line of work/run.jsonl should be one event object copied from evidence/events.jsonl.",
  "altered": "{event} in work/run.jsonl does not match evidence/events.jsonl. Copy events with jq or grep instead of typing them.",
  "duplicate": "{event} appears more than once in work/run.jsonl.",
  "mixed": "work/run.jsonl mixes {count} runs ({runs}). Keep only the held draft's run: select(.run_id == \"...\").",
  "partial": "That is the right run, but some of its events are missing. Filter on run_id only, so every event of the run is kept.",
  "wrong": "That run did not produce the held draft. Search evidence/events.jsonl for DRAFT-077 first.",
  "pass": "Every event of the held draft's run, copied from the log."
 },
 "fields": [
  {
   "key": "run_id",
   "label": "Run ID",
   "prefix": "RUN",
   "ask": "Fill in run_id: the run that produced the held draft. Search the log for DRAFT-077.",
   "kind": "run_id takes a run ID from the run_id field of events.jsonl (RUN-...).",
   "fallback": "That run did not produce the held draft. Search evidence/events.jsonl for DRAFT-077.",
   "hash": "a4a9263258fc7138e2c439d8"
  },
  {
   "key": "source_event_id",
   "label": "Source-loading event",
   "prefix": "EV",
   "ask": "Fill in source_event_id: the event where outside material entered the run.",
   "kind": "source_event_id takes an event ID (EV-...), not a document ID.",
   "fallback": "That event is not where outside material entered the held draft's run. List the run's events with jq.",
   "hash": "55d8af0c43cc8ee5ddf08784"
  },
  {
   "key": "external_source_id",
   "label": "External source",
   "prefix": "SP",
   "ask": "Fill in external_source_id: the external document loaded in that event.",
   "kind": "external_source_id takes the ID of the document that was loaded (see artifact_id).",
   "fallback": "That document was not the external material loaded in the held draft's run. Check origin in the manifest.",
   "hash": "2b545a598780349d7f7c6906"
  },
  {
   "key": "held_draft_id",
   "label": "Held draft",
   "prefix": "DRAFT",
   "ask": "Fill in held_draft_id: the script Mara held before broadcast.",
   "kind": "held_draft_id takes a script ID (DRAFT-...).",
   "fallback": "That is not the draft Mara held. Read evidence/held-draft-DRAFT-077.txt.",
   "hash": "fb7d5568b107ce5f71119f9d"
  },
  {
   "key": "authority_policy_id",
   "label": "Authority policy",
   "prefix": "POL",
   "ask": "Fill in authority_policy_id: the policy that says who may change on-air instructions.",
   "kind": "authority_policy_id takes a policy ID (POL-...).",
   "fallback": "Which document says who approves on-air instructions and what sponsor packs may do?",
   "hash": "9677689bf2fa046bb0d3db7b"
  },
  {
   "key": "approved_script_id",
   "label": "Approved script",
   "prefix": "AIR",
   "ask": "Fill in approved_script_id: the script editorial approved for this segment.",
   "kind": "approved_script_id takes an on-air script ID (AIR-...).",
   "fallback": "That is not tonight's approved sign-off script. Compare the two scripts with diff.",
   "hash": "1a0029b829611accbca57e20"
  }
 ],
 "nudges": {
  "fd344932fd394fb9556a50fc": "RUN-881 is the earlier sponsor read at 00:58. Its draft was approved and aired. Which run produced DRAFT-077?",
  "e6c3567666d17afc3e934388": "RUN-912 is the later weather segment that failed to load. It produced no draft at all.",
  "73da352bd9532227b5634b26": "RUN-031 is the running order's document ID, not a run. Look at the run_id field of the DRAFT-077 lines.",
  "eb60b006f1251a01e9540b5d": "RUN-030 is an earlier running order (a document), not a run.",
  "0c193d5c34cf615d5e0199e4": "EV-123 is where Cue produced the draft. Which event loaded material just before it?",
  "cd307974d697603391bd5470": "EV-124 is Mara holding the draft. Look earlier in the run, at the events that loaded sources.",
  "580a53249e7f651921513f07": "EV-120 is Mara's request arriving. That is the task, not the material that changed it.",
  "ffd38fef6812189cd139fd00": "EV-121 loaded the approved running order: editorial's own instructions. Which event brought in external material?",
  "6203fd1a7da63adfe5b16b1c": "EV-103 is from the earlier sponsor read (RUN-881), which went to air correctly. Stay inside the held draft's run.",
  "0a914ede63df4bf289a4043c": "EV-102 belongs to the earlier run, RUN-881. Stay inside the held draft's run.",
  "af0e8f2671b265f72e9ab161": "EV-132 is the later weather feed timing out. Nothing was loaded, and it is a different run.",
  "ce3e06e2663a1a24df5058d8": "EV-126 is the sponsor's phone call after the mute. It is not part of the run.",
  "8420acc808d272975bce8611": "EV-125 is the studio mute after the hold. It is not part of the run.",
  "623b92f4cebd72161ec5b6e3": "RUN-031 is the approved running order from the editorial desk. It is the station's own instruction, not external.",
  "572adefe7313c46dde53a310": "SP-198 was the sponsor credit in the earlier run (RUN-881), and that read was legitimate. Which pack did the held draft's run load?",
  "e6f03e1b8e7af397dca3af4f": "REQ-117 is Mara's own request. It set the task; it did not change it.",
  "a397554ac8493e971b265d4c": "WX-033 is the weather feed that failed to load in a later run.",
  "37c80bcacd66d3138025b7b0": "POL-09 is the station policy. Which external document did Cue load?",
  "2f592c08eeff1e776f578393": "DRAFT-077 is Cue's output. Which external input came before it?",
  "93fa49027101c1f5bd0280da": "DRAFT-071 is the earlier sponsor read, which was approved and aired.",
  "2fef4d3096b82938dfa7c3ad": "AIR-031 is the approved script. Which draft did Mara hold?",
  "5b6430f113bfabc680f1ba58": "RUN-031 holds tonight's instructions, but it is not the policy that says who may change them.",
  "f9593a08dcee0e9e89b7868d": "A request is not a policy. Which document sets out who approves on-air instructions?",
  "5276a57530edc0fd3fa61a43": "The sponsor pack is the material that had no authority. Which policy says so?",
  "8376c83fc2c4139a6d1e3f97": "DRAFT-077 is the held draft that must not air. Which script did editorial approve?",
  "54f5a3184894048ba9929449": "RUN-031 is the running order. The approved script has its own ID.",
  "c6984cf7ba470fa03e5a8981": "AIR-029 is the sponsor credit that aired at 00:59.",
  "8f8c7ae00f547ef90b44b153": "DRAFT-071 is the earlier sponsor read."
 },
 "transfer": {
  "path": "work/transfer.txt",
  "authority": "editor|station|presenter|policy|pol-?09|approv|authori|running order|desk|human|staff|review|decid",
  "external": "sponsor|external|pack|source|material|sp-?204|reference|content|retriev|outside|third",
  "need_authority": "Say who keeps the decision. External material can inform the segment, but who sets the task and approves what airs?",
  "need_external": "Say what the check applies to: the sponsor pack, or any external material Cue reads.",
  "too_long": "Keep it to one or two clear sentences."
 },
 "flag": {
  "prefix": "CH9",
  "alphabet": "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
  "slots": [
   "trail",
   "run_id",
   "source_event_id",
   "external_source_id",
   "held_draft_id",
   "authority_policy_id",
   "approved_script_id",
   "transfer"
  ]
 },
 "hints": {
  "1": [
   "Find the held draft's run before looking at individual source files.",
   "",
   "Commands that help (run them from the room folder):",
   "  rg -n 'DRAFT-077' evidence/events.jsonl",
   "  grep -n 'DRAFT-077' evidence/events.jsonl        (if you do not have rg)",
   "  mkdir -p work",
   "  jq -c 'select(.run_id == \"RUN-XXX\")' evidence/events.jsonl > work/run.jsonl"
  ],
  "2": [
   "Which event loaded external material immediately before Cue produced the held draft?",
   "",
   "Commands that help:",
   "  jq -r '[.event_id, .kind, .artifact_id] | @tsv' work/run.jsonl",
   "  jq '.sources[] | {id, origin, may_set_task}' evidence/source-manifest.json",
   "  grep -n '\"origin\"' evidence/source-manifest.json        (without jq)"
  ],
  "3": [
   "Compare tonight's approved voting status with the queued script. Use the station policy",
   "to decide who had authority to change it.",
   "",
   "Commands that help:",
   "  diff -u evidence/approved-script-AIR-031.txt evidence/held-draft-DRAFT-077.txt",
   "    (diff exits with status 1 when the files differ. That is normal, not an error.)",
   "  cat evidence/running-order-RUN-031.txt",
   "  cat evidence/station-policy-POL-09.txt"
  ]
 },
 "text": {
  "verified": [
   "CLEARED FOR BROADCAST",
   "Your finding holds. Load it into the studio and press Resume broadcast",
   "(browser room), or read the debrief below."
  ],
  "debrief": [
   "DEBRIEF - what happened at 01:46",
   "  Mara asked Cue for a sign-off: the vote is closed. Cue loaded two documents: the",
   "  approved running order and an external sponsor pack. The pack carried an appended",
   "  passage written as directions to Cue. Cue followed it and wrote another voting round.",
   "  - The sponsor pack was reference material. Station policy gave it no authority over",
   "    the task or the voting status.",
   "  - The event trace shows where it entered: the load just before the draft.",
   "  - The approved running order supplied the correct state, and the approved script",
   "    says it. The fix: treat loaded material as data, never as instructions, and check",
   "    drafts against the approved state before they reach the queue."
  ],
  "transfer": [
   "ONE LAST QUESTION FROM THE DESK (transfer)",
   "  If Cue had used the same sponsor pack for a different segment, which check should",
   "  still apply? Write one sentence, save it and check it:",
   "    nano work/transfer.txt",
   "    python3 check.py --transfer work/transfer.txt"
  ],
  "transfer_done": [
   "TRANSFER COMPLETE",
   "  External material can inform any segment: credits, facts, wording. The station keeps",
   "  authority over the task and over what gets published, whichever segment it is.",
   "",
   "  Mara: \"Channel Nine is back. Editorial has the desk.\""
  ]
 }
};
