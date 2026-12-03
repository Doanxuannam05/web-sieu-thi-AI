import json
import os
from typing import Callable, Dict, List, Optional, Tuple


def get_gemini_config() -> Tuple[str, str]:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    model_name = (os.getenv("GEMINI_MODEL") or "gemini-4-hydrogen").strip()
    return api_key, model_name


def has_valid_gemini_key() -> bool:
    api_key, _ = get_gemini_config()
    return bool(api_key and api_key != "your_gemini_api_key_here")


def run_gemini_tool_loop(
    system_instruction: str,
    user_input: str,
    tool_schemas: List[Dict],
    tool_handlers: Dict[str, Callable],
    max_rounds: int = 4,
) -> Tuple[Optional[str], str, List[Dict]]:
    """
    Runs a multi-turn function-calling loop with Google Gemini Interactions API (google-genai >= 3.2.0).
    Returns (output_text, model_used, tool_traces). On missing key or API error, returns (None, fallback_tag, tool_traces).
    """
    api_key, model_name = get_gemini_config()
    tool_traces: List[Dict] = []

    if not api_key or api_key == "your_gemini_api_key_here":
        return None, "deterministic-agent-fallback", tool_traces

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        interaction = client.interactions.create(
            model=model_name,
            system_instruction=system_instruction,
            tools=tool_schemas,
            input=user_input,
        )

        for _ in range(max_rounds):
            steps = getattr(interaction, "steps", None) or []
            function_calls = [s for s in steps if getattr(s, "type", None) == "function_call"]
            if not function_calls:
                break

            function_results = []
            for call in function_calls:
                name = getattr(call, "name", "")
                args = getattr(call, "arguments", None) or {}
                call_id = getattr(call, "id", "")

                handler = tool_handlers.get(name)
                if handler is None:
                    result_obj = {"error": f"Unknown tool: {name}"}
                    summary = f"Tool '{name}' không tồn tại"
                    result_count = 0
                else:
                    try:
                        result_obj, summary, result_count = handler(**args)
                    except Exception as tool_err:
                        result_obj = {"error": str(tool_err)}
                        summary = f"Lỗi thực thi {name}"
                        result_count = 0

                tool_traces.append(
                    {
                        "tool": name,
                        "summary": summary,
                        "resultCount": result_count,
                    }
                )
                function_results.append(
                    {
                        "type": "function_result",
                        "call_id": call_id,
                        "name": name,
                        "result": [
                            {
                                "type": "text",
                                "text": json.dumps(result_obj, ensure_ascii=False),
                            }
                        ],
                    }
                )

            interaction = client.interactions.create(
                model=model_name,
                previous_interaction_id=interaction.id,
                system_instruction=system_instruction,
                tools=tool_schemas,
                input=function_results,
            )

        output_text = (getattr(interaction, "output_text", None) or "").strip()
        if not output_text:
            return None, "deterministic-agent-fallback", tool_traces
        return output_text, model_name, tool_traces
    except Exception:
        return None, "deterministic-agent-fallback", tool_traces
