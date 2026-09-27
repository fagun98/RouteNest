type ChromeMessageSender = {
  tab?: ChromeTab;
};

type ChromeTab = {
  id?: number;
  url?: string;
  active?: boolean;
  windowId?: number;
};

type ChromeChange<T = unknown> = {
  oldValue?: T;
  newValue?: T;
};

type ChromeEvent<T extends (...args: any[]) => unknown> = {
  addListener(callback: T): void;
  removeListener(callback: T): void;
};

declare const chrome: {
  runtime: {
    id: string;
    lastError?: { message?: string };
    getURL(path: string): string;
    sendMessage(message: unknown): Promise<unknown>;
    onInstalled: ChromeEvent<() => void>;
    onStartup: ChromeEvent<() => void>;
    onMessage: ChromeEvent<
      (
        message: unknown,
        sender: ChromeMessageSender,
        sendResponse: (response?: unknown) => void,
      ) => boolean | void
    >;
  };
  storage: {
    local: {
      get(
        keys?: string | string[] | Record<string, unknown>,
      ): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      remove(keys: string | string[]): Promise<void>;
      clear(): Promise<void>;
    };
    onChanged: ChromeEvent<
      (
        changes: Record<string, ChromeChange>,
        areaName: "local" | "sync" | "managed" | "session",
      ) => void
    >;
  };
  tabs: {
    query(queryInfo: Record<string, unknown>): Promise<ChromeTab[]>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    onUpdated: ChromeEvent<
      (
        tabId: number,
        changeInfo: { status?: string; url?: string },
        tab: ChromeTab,
      ) => void
    >;
    onActivated: ChromeEvent<(activeInfo: { tabId: number }) => void>;
    onRemoved: ChromeEvent<(tabId: number) => void>;
  };
  sidePanel: {
    setPanelBehavior(options: {
      openPanelOnActionClick: boolean;
    }): Promise<void>;
    setOptions(options: {
      tabId?: number;
      path?: string;
      enabled?: boolean;
    }): Promise<void>;
  };
  permissions: {
    contains(permissions: {
      permissions?: string[];
      origins?: string[];
    }): Promise<boolean>;
    request(permissions: {
      permissions?: string[];
      origins?: string[];
    }): Promise<boolean>;
    remove(permissions: {
      permissions?: string[];
      origins?: string[];
    }): Promise<boolean>;
    onRemoved: ChromeEvent<
      (permissions: { permissions?: string[]; origins?: string[] }) => void
    >;
  };
  scripting: {
    executeScript(options: {
      target: { tabId: number; allFrames?: boolean };
      files: string[];
      world?: "ISOLATED" | "MAIN";
    }): Promise<unknown[]>;
  };
};
