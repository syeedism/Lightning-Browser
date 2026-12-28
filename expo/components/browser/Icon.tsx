import { type AndroidSymbol, type SFSymbol, SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { type ColorValue, Pressable, type PressableProps } from "react-native";

import { symbolProps } from "@/lib/symbols";
import { cn } from "@/lib/utils";

type IconProps = { name: SFSymbol; android?: AndroidSymbol; size?: number; color: ColorValue };

export function Icon({ name, android, size = 22, color }: IconProps) {
  return <SymbolView {...symbolProps(name, { android })} size={size} tintColor={color} />;
}

/** A 44 pt icon target for the bars; `label` is what a screen reader says. */
export function IconButton({
  label,
  disabled,
  className,
  children,
  ...props
}: PressableProps & { label: string; className?: string; children?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      className={cn("min-h-[44px] min-w-[44px] flex-row items-center justify-center rounded-control active:bg-chrome-raised", disabled && "opacity-40", className)}
      {...props}
    >
      {children}
    </Pressable>
  );
}
