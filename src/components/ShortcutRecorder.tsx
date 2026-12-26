import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { cn } from "@/lib/utils";
import { formatShortcutDisplay, shortcutFromKeyboardEvent } from "@/lib/shortcuts";

interface ShortcutRecorderProps {
  shortcut: string;
  onChange: (shortcut: string) => Promise<void> | void;
}

export default function ShortcutRecorder({ shortcut, onChange }: ShortcutRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isRecording) {
      buttonRef.current?.focus();
    }
  }, [isRecording]);

  const handleKeyDown = async (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (!isRecording) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (event.key === "Escape") {
      setIsRecording(false);
      return;
    }

    const nextShortcut = shortcutFromKeyboardEvent(event.nativeEvent);
    if (!nextShortcut) {
      return;
    }

    await onChange(nextShortcut);
    setIsRecording(false);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      data-shortcut-recorder="true"
      onClick={() => setIsRecording(true)}
      onKeyDown={handleKeyDown}
      onBlur={() => setIsRecording(false)}
      className={cn(
        "inline-flex h-7 min-w-[96px] items-center justify-center rounded-md border px-2.5 font-mono text-[12px] tracking-wide transition-colors",
        isRecording
          ? "border-primary-500/80 bg-primary-50 text-primary-700 ring-2 ring-primary-500/20 dark:bg-primary-900/25 dark:text-primary-200"
          : "border-black/[0.08] bg-black/[0.035] text-gray-700 hover:bg-black/[0.06] dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-gray-200 dark:hover:bg-white/[0.1]",
      )}
    >
      {isRecording ? "按下新的组合键" : formatShortcutDisplay(shortcut)}
    </button>
  );
}
