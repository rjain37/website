import React from "react";
import Link from "next/link";
import { GetStaticProps } from "next";
import Head from "next/head";
import NavBar from "@/components/NavBar";
import { getSortedPostsMeta } from "@/lib/getPosts";
import { PostMeta } from "@/lib/types";
import Footer from "@/components/Footer";
import HomepagePostLayout from "@/layouts/HomepagePostLayout";
import NowPlaying from "@/components/NowPlaying";
import Image from "next/image";

const linkClass =
  "font-medium text-contrast-700 underline decoration-dark-300 underline-offset-4 hover:text-contrast-500 dark:text-contrast-500 dark:decoration-dark-600 dark:hover:text-contrast-400";

const experience = [
  {
    when: "Summer 2026",
    role: "Quantitative Research Intern",
    company: "DRW",
    href: "https://drw.com",
  },
  {
    when: "Summer 2025",
    role: "Quantitative Trader Intern",
    company: "Chicago Trading Company",
    href: "https://www.chicagotrading.com",
  },
  {
    when: "Summer 2024",
    role: "Software Engineer Intern",
    company: "qBraid",
    href: "https://www.qbraid.com",
  },
];

const friends = [
  { name: "Krish Matta", href: "https://krishmatta.net/" },
  { name: "Jaden Chung", href: "https://www.jadenchung.dev/" },
  { name: "Lloyd Ko", href: "https://ldswko.github.io/" },
  { name: "Philip Yi", href: "https://www.philipyi.com/" },
];

export default function Home({ posts }: { posts: PostMeta[] }) {
  return (
    <div>
      <Head>
        <title>Rohan&apos;s Website | Portfolio</title>
        <link rel="icon" href="/favicon.ico" />
      </Head>
      <NavBar />
      <div className={"bg-dark-100 px-4 dark:bg-black sm:px-8"}>
        <div
          className={
            "mx-auto flex w-full max-w-prose flex-col justify-center py-16"
          }
        >
          <section
            className={
              "mt-16 w-full self-start text-dark-900 dark:text-gray-50"
            }
          >
            <h1 className={"text-4xl font-semibold"}>Rohan Jain</h1>
            <div className="mt-4">
              <NowPlaying />
            </div>

          </section>
          <section className="my-8 space-y-4 text-lg">
            <Image
              src="/images/pfp3.jpg"
              alt="Rohan Jain's profile picture"
              width={300}
              height={300}
              style={{
                width: "45%",
                height: "auto",
                float: "right",
                margin: "12px",
                borderRadius: "5%",
              }}
            />
            <p>
              Hey! I'm Rohan. I graduated from the <a href="https://cmu.edu" className="font-medium text-contrast-700 hover:text-contrast-500 dark:text-contrast-500 dark:hover:text-contrast-400" target="-blank">Carnegie Mellon</a> School of Computer Science. I currently work on deep learning research. {" "}
            </p>
            <p>
              Talk to me about music! Check out some of my playlists {" "}
              <a href="https://sptfy.in/rohanjain" className="font-medium text-contrast-700 hover:text-contrast-500 dark:text-contrast-500 dark:hover:text-contrast-400" target="_blank" rel="noopener noreferrer">here</a>.
            </p>
            
          </section>
          <section className="clear-both mb-8 text-dark-900 dark:text-gray-50">
            <h2 className="mb-4 text-lg font-semibold text-dark-500 dark:text-dark-400">
              experience
            </h2>
            <ul className="space-y-3">
              {experience.map((job) => (
                <li
                  key={job.when}
                  className="grid grid-cols-1 gap-x-6 sm:grid-cols-[8.5rem_1fr]"
                >
                  <span className="text-dark-500 dark:text-dark-400">
                    {job.when}
                  </span>
                  <span>
                    {job.role},{" "}
                    <a
                      href={job.href}
                      target="_blank"
                      rel="noreferrer"
                      className={linkClass}
                    >
                      {job.company}
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="mb-8 text-dark-900 dark:text-gray-50">
            <h2 className="mb-4 text-lg font-semibold text-dark-500 dark:text-dark-400">
              sites of friends
            </h2>
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              {friends.map((friend) => (
                <li key={friend.href}>
                  <a
                    href={friend.href}
                    target="_blank"
                    rel="noreferrer"
                    className={linkClass}
                  >
                    {friend.name}
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <hr></hr>
          <br></br>
          <section className={"self-stretch"}>
            <h3 className="text-center text-2xl font-light text-dark-500">
              <code>ls /Posts</code>
            </h3>
            <HomepagePostLayout posts={posts} />
          </section>
          <hr></hr>
          <br></br>
          {/* <section  className={"self-stretch"}>
          <h3 className="text-center text-2xl font-light text-light-500">
              <code>ls /Recent Top Songs</code>
          </h3>
          </section> */}
        </div>
      </div>
      <Footer />
    </div>
  );
}

export const getStaticProps: GetStaticProps = async () => {
  // Only the 8 most recent posts show on the homepage (sorted newest first)
  const posts = (await getSortedPostsMeta()).slice(0, 8);
  return {
    props: {
      posts,
    },
  };
};
