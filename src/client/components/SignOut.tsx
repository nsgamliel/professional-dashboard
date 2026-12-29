import { useHasLogin } from "../api";

/** Only on the live site. */
export function SignOut() {
  if (!useHasLogin()) return null;
  return (
    <form method="post" action="/auth/logout">
      <button className="w-full whitespace-nowrap rounded-md px-3 py-2 text-left outline-offset-[-3px] hover:bg-white/10 focus-visible:outline-white">
        Sign out everywhere
      </button>
    </form>
  );
}
