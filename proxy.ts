import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/auth(.*)",
  "/legal(.*)",
  "/blog(.*)",
  "/makers(.*)",
  "/events(.*)",
  "/shortlinks/(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params.
    // Media extensions must be listed here or Clerk protects them and the
    // request is rewritten to /404 for signed-out visitors.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|avif|png|gif|svg|ico|csv|docx?|xlsx?|zip|pdf|webmanifest|webm|mp4|m4v|mov|ogv|ogg|mp3|wav|lottie|ttf|woff2?)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
