"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle, Info, X } from "lucide-react";
import { Toast } from "radix-ui";

type ToastMessage = {
  message: string;
  variant?: "info" | "success" | "error";
};
type ToastItem = ToastMessage & { id: number };
type ToastContextValue = (message: ToastMessage) => void;

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error("useToast requires Toaster");
  return notify;
}

export function Toaster({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const notify = useCallback<ToastContextValue>((message) => {
    const id = ++nextId.current;
    setItems((current) => [...current.slice(-2), { ...message, id }]);
  }, []);

  return (
    <ToastContext.Provider value={notify}>
      <Toast.Provider duration={6000} swipeDirection="right">
        {children}
        {items.map(({ id, message, variant = "info" }) => {
          const Icon = variant === "error" ? AlertCircle : variant === "success" ? CheckCircle : Info;
          return (
            <Toast.Root
              key={id}
              data-slot="toast"
              type={variant === "error" ? "foreground" : "background"}
              onOpenChange={(open) => {
                if (!open) setItems((current) => current.filter((item) => item.id !== id));
              }}
              className={`flex items-start gap-3 border bg-card p-4 text-foreground shadow-lg ${variant === "error" ? "border-primary" : "border-border"}`}
            >
              <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
              <Toast.Description className="flex-1 text-sm leading-relaxed">{message}</Toast.Description>
              <Toast.Close className="grid size-7 shrink-0 place-items-center hover:bg-secondary" aria-label="Dismiss notification">
                <X className="size-4" />
              </Toast.Close>
            </Toast.Root>
          );
        })}
        <Toast.Viewport className="fixed right-4 bottom-20 z-50 flex w-[calc(100%-2rem)] max-w-sm list-none flex-col gap-2 outline-none md:bottom-4" />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}
