from langgraph.graph import END, StateGraph

from app.agent.nodes import (
    generate_patch,
    investigate_bugs,
    validate_patch_syntax,
    verify_in_sandbox,
)
from app.agent.state import AgentState


def route_after_investigation(state: AgentState) -> str:
    if state.get("bug_found"):
        return "generate_patch"
    return END


def route_after_syntax_check(state: AgentState) -> str:
    if state.get("patch_syntax_valid"):
        return "verify_in_sandbox"
    if state.get("retry_count", 0) < state.get("max_retries", 3):
        return "generate_patch"
    return END


def route_after_sandbox(state: AgentState) -> str:
    status = state.get("verification_status")
    if status in {"VERIFIED", "INCONCLUSIVE", "REJECTED"}:
        return END
    if state.get("retry_count", 0) < state.get("max_retries", 3):
        return "generate_patch"
    return END


def build_agent_graph():
    workflow = StateGraph(AgentState)

    workflow.add_node("investigate_bugs", investigate_bugs)
    workflow.add_node("generate_patch", generate_patch)
    workflow.add_node("validate_patch_syntax", validate_patch_syntax)
    workflow.add_node("verify_in_sandbox", verify_in_sandbox)

    workflow.set_entry_point("investigate_bugs")

    workflow.add_conditional_edges(
        "investigate_bugs",
        route_after_investigation,
        {
            "generate_patch": "generate_patch",
            END: END,
        },
    )
    workflow.add_edge("generate_patch", "validate_patch_syntax")
    workflow.add_conditional_edges(
        "validate_patch_syntax",
        route_after_syntax_check,
        {
            "verify_in_sandbox": "verify_in_sandbox",
            "generate_patch": "generate_patch",
            END: END,
        },
    )
    workflow.add_conditional_edges(
        "verify_in_sandbox",
        route_after_sandbox,
        {
            "generate_patch": "generate_patch",
            END: END,
        },
    )

    return workflow.compile()