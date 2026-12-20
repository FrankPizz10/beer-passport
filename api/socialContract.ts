/** HTTP 202 is the existing follow-request response for private targets. */
export function friendRequestResult(httpStatus: number): "pending" | "friend" {
  return httpStatus === 202 ? "pending" : "friend";
}
