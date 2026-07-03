import RandomClient from "./RandomClient";

export default function RandomPage() {
  return (
    <div className="mx-auto max-w-xl px-5 py-10">
      <h1 className="text-center font-serif text-xl font-bold text-night">무작위 추억</h1>
      <div className="mt-6">
        <RandomClient />
      </div>
    </div>
  );
}
