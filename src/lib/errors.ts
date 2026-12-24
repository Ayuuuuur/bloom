export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function found<T>(value: T | null | undefined) {
  if (!value) throw new Problem(404, "Record not found.");
  return value;
}
