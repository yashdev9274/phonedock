import type { ErrorName, Reply, Request } from './messages.ts';

export class RequestError extends Error {
  readonly reason: ErrorName;

  constructor(reason: ErrorName) {
    super(reason);
    this.reason = reason;
  }
}

type Waiting = {
  resolve: (reply: Reply) => void;
  reject: (error: RequestError) => void;
  timer: ReturnType<typeof setTimeout>;
};

/** Matches each reply from the Mac to the request that asked for it. */
export class Requests {
  private readonly waiting = new Map<number, Waiting>();
  private readonly write: (text: string) => void;
  private readonly timeoutMs: number;
  private lastId = 0;

  constructor(write: (text: string) => void, timeoutMs = 20_000) {
    this.write = write;
    this.timeoutMs = timeoutMs;
  }

  send(request: Request): Promise<Reply> {
    const requestId = ++this.lastId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(requestId);
        reject(new RequestError('timeout'));
      }, this.timeoutMs);
      this.waiting.set(requestId, { resolve, reject, timer });
      this.write(JSON.stringify({ ...request, requestId }));
    });
  }

  settle(reply: Reply) {
    const waiting = this.waiting.get(reply.requestId);
    if (!waiting) return;
    this.waiting.delete(reply.requestId);
    clearTimeout(waiting.timer);
    if (reply.type === 'result' && !reply.ok) {
      waiting.reject(new RequestError(reply.error ?? 'failed'));
    } else {
      waiting.resolve(reply);
    }
  }

  failAll() {
    for (const { reject, timer } of this.waiting.values()) {
      clearTimeout(timer);
      reject(new RequestError('disconnected'));
    }
    this.waiting.clear();
  }
}
