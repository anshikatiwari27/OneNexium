"use client"

export function AuthDivider() {
  return (
    <div className="relative mx-auto my-6 w-full max-w-sm">
      <div className="absolute inset-0 flex items-center">
        <span className="w-full border-t border-gray-200 dark:border-zinc-800" />
      </div>
      <span className="relative flex justify-center text-xs font-medium uppercase tracking-widest">
        <span className="bg-white px-2 text-gray-500 dark:bg-zinc-900 dark:text-zinc-400">
        Or continue with email
        </span>
      </span>
    </div>
  )
}
