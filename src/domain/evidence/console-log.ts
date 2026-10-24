/**
 * What the console log keeps.
 *
 * The console is evidence: a JavaScript error with its stack is often the
 * whole finding, and a page that logs its own session token is a finding in
 * itself. So the messages are kept — but a page can print a thousand of them,
 * and a log that grows without bound is a log that will eventually push every
 * other run's evidence off the disk.
 *
 * Two limits, both honest about what they dropped:
 *
 * - **200 lines.** A run has a budget of 30 actions, so 200 lines is several
 *   messages per action. Past that, the messages are counted rather than
 *   written, and the count is written down when the run ends.
 * - **500 characters per message.** One page can print a megabyte in a single
 *   `console.log`. A cut message says that it was cut.
 *
 * Pure: it decides about strings, it does not touch a filesystem.
 */

/** The most console messages one run's log keeps. */
export const MAX_CONSOLE_LINES = 200

/** The most characters of one console message the log keeps. */
export const MAX_CONSOLE_TEXT = 500

/** One line of the console log. */
export type ConsoleLogLine = {
  /** The kind of message — `error`, `warning`, `log`, and so on. */
  type: string
  /** The message. */
  text: string
  /** Whether the message was cut to the limit. */
  truncated?: boolean
}

/** Cut a console message to the limit, and say whether it was cut. */
export function boundConsoleLine(message: { type: string; text: string }): ConsoleLogLine {
  if (message.text.length <= MAX_CONSOLE_TEXT) {
    return { type: message.type, text: message.text }
  }
  return {
    type: message.type,
    text: message.text.slice(0, MAX_CONSOLE_TEXT),
    truncated: true,
  }
}

/**
 * The note that says how many messages were not written.
 *
 * It is written when the run ends, so a reader of the console log can tell
 * that the log is complete — or, when it is not, exactly how much is missing
 * instead of guessing.
 */
export function droppedConsoleNote(dropped: number): ConsoleLogLine {
  return {
    type: 'dropped',
    text:
      `${dropped} console message(s) were not written: the console log keeps the first ` +
      `${MAX_CONSOLE_LINES}.`,
  }
}
