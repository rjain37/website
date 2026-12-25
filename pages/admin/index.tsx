import { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../api/auth/[...nextauth]";
import { useSession, signOut } from "next-auth/react";
import NavBar from "@/components/NavBar";
import Head from "next/head";
import Link from "next/link";
import { useState, useEffect } from "react";
import { FiGlobe } from "react-icons/fi";
import LocationMapModal from "@/components/admin/LocationMapModal";

interface BlogPost {
  id: string;
  title: string;
  slug: string;
  createdAt: any;
  updatedAt: any;
  published: boolean;
}

export default function AdminDashboard() {
  const { data: session } = useSession();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewCounts, setViewCounts] = useState<Record<string, number | null>>({});
  const [loadingViews, setLoadingViews] = useState(false);
  const [viewsMessage, setViewsMessage] = useState("");
  const [locationMapOpen, setLocationMapOpen] = useState(false);

  useEffect(() => {
    const fetchPosts = async () => {
      try {
        const res = await fetch("/api/posts");
        if (!res.ok) throw new Error(`Failed to fetch posts (${res.status})`);
        const fetchedPosts: BlogPost[] = await res.json();

        setPosts(fetchedPosts);
        if (fetchedPosts.length) {
          setLoadingViews(true);
          fetch("/api/admin/post-views/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ slugs: fetchedPosts.map((post) => post.slug) }),
          })
            .then(async (response) => {
              const result = await response.json();
              if (!response.ok) throw new Error(result.error || "View counts are unavailable.");
              setViewCounts(result.counts);
              setViewsMessage(result.warning || "");
            })
            .catch((error: Error) => setViewsMessage(error.message || "View counts are unavailable."))
            .finally(() => setLoadingViews(false));
        }
      } catch (error) {
        console.error("Error fetching posts:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPosts();
  }, []);

  if (!session) {
    return <div>Loading...</div>;
  }

  return (
    <>
      <Head>
        <title>Admin Dashboard</title>
      </Head>
      <NavBar />
      <div className="min-h-screen bg-white pt-24 dark:bg-dark-900">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between pb-6">
            <h1 className="text-3xl font-bold text-primary-900 dark:text-primary-400">
              Admin Dashboard
            </h1>
            <div className="flex items-center gap-4">
              <p className="text-gray-600 dark:text-gray-300">
                Signed in as {session.user?.email}
              </p>
              <button
                onClick={() => signOut({ callbackUrl: "/" })}
                className="rounded-md border border-transparent bg-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
              >
                Sign out
              </button>
            </div>
          </div>
          
          <div className="mb-8 flex flex-wrap gap-3">
            <Link href="/admin/posts/new">
              <div className="inline-flex items-center rounded-md border border-transparent bg-primary-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2">
                Create New Post
              </div>
            </Link>
            <Link href="/admin/photos">
              <div className="inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:border-gray-600 dark:bg-dark-800 dark:text-gray-200 dark:hover:bg-dark-700">
                Manage Photos
              </div>
            </Link>
            <button type="button" onClick={() => setLocationMapOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:border-gray-600 dark:bg-dark-800 dark:text-gray-200 dark:hover:bg-dark-700">
              <FiGlobe aria-hidden="true" /> View map
            </button>
          </div>
          <LocationMapModal open={locationMapOpen} onClose={() => setLocationMapOpen(false)} posts={posts.filter((post) => post.published !== false)} />

          <div className="mt-4 overflow-hidden rounded-lg bg-white shadow dark:bg-dark-800">
            <div className="px-4 py-5 sm:p-6">
              <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-white">
                Your Blog Posts
              </h2>
              {viewsMessage && (
                <p className="mb-3 text-sm text-gray-500 dark:text-gray-400" role="status">
                  {viewsMessage}
                </p>
              )}
              
              {loading ? (
                <p className="text-gray-600 dark:text-gray-300">Loading posts...</p>
              ) : posts.length === 0 ? (
                <p className="text-gray-600 dark:text-gray-300">
                  No posts yet. Create your first post!
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-dark-700">
                      <tr>
                        <th
                          scope="col"
                          className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-300"
                        >
                          Title
                        </th>
                        <th
                          scope="col"
                          className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-300"
                        >
                          Slug
                        </th>
                        <th
                          scope="col"
                          className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-300"
                        >
                          Status
                        </th>
                        <th
                          scope="col"
                          className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-300"
                        >
                          Created
                        </th>
                        <th
                          scope="col"
                          className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-300"
                          title="Recorded production page views since Vercel Analytics was enabled"
                        >
                          Views
                        </th>
                        <th
                          scope="col"
                          className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-300"
                        >
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 bg-white dark:divide-gray-700 dark:bg-dark-800">
                      {posts.map((post) => (
                        <tr key={post.id}>
                          <td className="whitespace-nowrap px-6 py-4">
                            <div className="text-sm font-medium text-gray-900 dark:text-white">
                              {post.title}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-6 py-4">
                            <div className="text-sm text-gray-500 dark:text-gray-300">
                              {post.slug}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-6 py-4">
                            <span
                              className={`inline-flex rounded-full px-2 text-xs font-semibold leading-5 ${
                                post.published
                                  ? "bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-100"
                                  : "bg-yellow-100 text-yellow-800 dark:bg-yellow-800 dark:text-yellow-100"
                              }`}
                            >
                              {post.published ? "Published" : "Draft"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500 dark:text-gray-300">
                            {post.createdAt?.toDate
                              ? new Date(post.createdAt.toDate()).toLocaleDateString()
                              : new Date(post.createdAt).toLocaleDateString()}
                          </td>
                          <td className="whitespace-nowrap px-6 py-4 text-right text-sm tabular-nums text-gray-700 dark:text-gray-300">
                            {loadingViews ? "…" : typeof viewCounts[post.slug] === "number" ? viewCounts[post.slug]?.toLocaleString() : "—"}
                          </td>
                          <td className="whitespace-nowrap px-6 py-4 text-sm font-medium">
                            <Link href={`/admin/posts/edit/${post.id}`}>
                              <div className="text-indigo-600 hover:text-indigo-900 dark:text-indigo-400 dark:hover:text-indigo-300">
                                Edit
                              </div>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  const session = await getServerSession(context.req, context.res, authOptions);

  if (!session) {
    return {
      redirect: {
        destination: "/auth/signin",
        permanent: false,
      },
    };
  }

  return {
    props: { session },
  };
}
