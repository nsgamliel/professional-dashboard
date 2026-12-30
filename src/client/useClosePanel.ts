import { useLocation, useNavigate } from "react-router";

/** Closes a panel that has its own address, returning to the list it was opened from. */
export function useClosePanel() {
  const { search, state } = useLocation();
  const navigate = useNavigate();
  return () => {
    // Going back, when there's a list to go back to, keeps the browser's history tidy.
    if (state?.fromList) void navigate(-1);
    else void navigate({ pathname: "..", search }, { replace: true, preventScrollReset: true });
  };
}
