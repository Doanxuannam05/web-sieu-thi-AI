import json
import logging
import os
from typing import Callable, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)


def get_gemini_config() -> Tuple[str, str]:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    model_name = (os.getenv("GEMINI_MODEL") or "gemini-2.5-flash").strip()
    if model_name == "gemini-4-hydrogen":
        model_name = "gemini-2.5-flash"
    return api_key, model_name


def has_valid_gemini_key() -> bool:
    api_key, _ = get_gemini_config()
    if not api_key:
        return False
    lower = api_key.lower()
    if lower in ("your_gemini_api_key_here", "placeholder", "none", "null"):
        return False
    return True


def run_gemini_tool_loop(
    system_instruction: str,
    user_input: str,
    tool_schemas: List[Dict],
    tool_handlers: Dict[str, Callable],
    max_rounds: int = 4,
) -> Tuple[Optional[str], str, List[Dict]]:
    """
    Runs a multi-turn function-calling loop with Google Gemini SDK (google-genai).
    Returns (output_text, model_used, tool_traces). On missing key or API error, returns (None, fallback_tag, tool_traces).
    """
    api_key, model_name = get_gemini_config()
    tool_traces: List[Dict] = []

    if not has_valid_gemini_key():
        return None, "deterministic-agent-fallback", tool_traces

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)

        declarations = [
            types.FunctionDeclaration(
                name=s["name"],
                description=s.get("description", ""),
                parameters_json_schema=s.get("parameters"),
            )
            for s in tool_schemas
        ]
        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            tools=[types.Tool(function_declarations=declarations)],
            temperature=0.3,
        )

        contents: List[types.Content] = [
            types.Content(role="user", parts=[types.Part.from_text(text=user_input)])
        ]

        for _ in range(max_rounds):
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )

            function_calls = getattr(response, "function_calls", None) or []
            if not function_calls:
                output_text = (getattr(response, "text", None) or "").strip()
                if output_text:
                    return output_text, model_name, tool_traces
                return None, "deterministic-agent-fallback", tool_traces

            candidates = getattr(response, "candidates", None) or []
            if candidates and getattr(candidates[0], "content", None):
                contents.append(candidates[0].content)

            response_parts = []
            for call in function_calls:
                name = getattr(call, "name", "")
                args = dict(getattr(call, "args", None) or {})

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
                response_parts.append(
                    types.Part.from_function_response(
                        name=name,
                        response={"result": result_obj},
                    )
                )

            contents.append(types.Content(role="user", parts=response_parts))

        # Final synthesis turn without further tool calls
        final_resp = client.models.generate_content(
            model=model_name,
            contents=contents,
            config=types.GenerateContentConfig(system_instruction=system_instruction, temperature=0.3),
        )
        output_text = (getattr(final_resp, "text", None) or "").strip()
        if not output_text:
            return None, "deterministic-agent-fallback", tool_traces
        return output_text, model_name, tool_traces
    except Exception as ex:
        logger.warning("Gemini tool loop failed (%s): %s", model_name, ex)
        return None, "deterministic-agent-fallback", tool_traces
