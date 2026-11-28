"""Every API error has the shape {"error": "<message safe to show>", "code": "<machine code>"}."""

from fastapi.responses import JSONResponse

KEY_NOT_SET = "key_not_set"


class ApiError(Exception):
    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def key_not_set(name: str) -> ApiError:
    return ApiError(KEY_NOT_SET, f"Key not set: {name}", 503)


def error_response(code: str, message: str, status: int, headers: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse({"error": message, "code": code}, status_code=status, headers=headers)
