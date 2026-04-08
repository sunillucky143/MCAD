import { EventMap, EventName, EventHandler, IEventBus } from '@mcp-cad/shared-types';

export class EventBus implements IEventBus {
  private handlers: Map<string, Set<EventHandler<EventName>>> = new Map();

  publish<T extends EventName>(event: T, payload: EventMap[T]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of set) {
      try {
        (handler as EventHandler<T>)(payload);
      } catch (err) {
        console.error(`[EventBus] Error in handler for "${event}":`, err);
      }
    }
  }

  subscribe<T extends EventName>(event: T, handler: EventHandler<T>): void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler as EventHandler<EventName>);
  }

  unsubscribe<T extends EventName>(event: T, handler: EventHandler<T>): void {
    const set = this.handlers.get(event);
    if (!set) return;
    set.delete(handler as EventHandler<EventName>);
    if (set.size === 0) {
      this.handlers.delete(event);
    }
  }

  clear(): void {
    this.handlers.clear();
  }

  listenerCount(event: EventName): number {
    return this.handlers.get(event)?.size ?? 0;
  }
}
