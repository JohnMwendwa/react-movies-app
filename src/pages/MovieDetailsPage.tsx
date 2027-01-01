import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import MovieDetails from "../components/MovieDetails";
import { Movie } from "../contexts/searchMoviesContext";
import NotFoundPage from "./404";
import MovieDetailsSkeleton from "../components/loading/MovieDetailsSkeleton";

export interface MovieDetailsProps extends Movie {
  medium_screenshot_image1: string;
  medium_screenshot_image2: string;
  medium_screenshot_image3: string;
}

interface MovieLookupResponse {
  status: string;
  data?: {
    movies?: Array<Pick<Movie, "id" | "slug">>;
  };
}

interface MovieDetailsResponse {
  status: string;
  data?: {
    movie?: MovieDetailsProps;
  };
}

async function resolveMovieId(
  routeId: string,
  signal: AbortSignal
): Promise<number | null> {
  // New movie links use the stable numeric YTS ID and can be loaded directly.
  if (/^\\d+$/.test(routeId)) {
    const movieId = Number(routeId);
    return Number.isSafeInteger(movieId) && movieId > 0 ? movieId : null;
  }

  // Keep older slug-based links working without relying on the in-memory catalog.
  const queryTerm = routeId.replace(/-/g, " ");
  const response = await fetch(
    `https://yts.mx/api/v2/list_movies.json?limit=50&query_term=${encodeURIComponent(queryTerm)}`,
    { signal }
  );

  if (!response.ok) {
    return null;
  }

  const result = (await response.json()) as MovieLookupResponse;
  if (result.status !== "ok") {
    return null;
  }

  return result.data?.movies?.find((movie) => movie.slug === routeId)?.id ?? null;
}

export default function MovieDetailsPage() {
  const [movie, setMovie] = useState<MovieDetailsProps | null>(null);
  const [loading, setLoading] = useState(true);
  const { id: routeId = "" } = useParams();

  useEffect(() => {
    const controller = new AbortController();

    const fetchMovie = async () => {
      setLoading(true);
      setMovie(null);

      try {
        const movieId = await resolveMovieId(routeId, controller.signal);
        if (!movieId) {
          return;
        }

        const response = await fetch(
          `https://yts.mx/api/v2/movie_details.json?movie_id=${movieId}&with_images=true&with_cast=true`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          return;
        }

        const result = (await response.json()) as MovieDetailsResponse;
        if (result.status === "ok" && result.data?.movie) {
          setMovie(result.data.movie);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setMovie(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    if (routeId) {
      void fetchMovie();
    } else {
      setLoading(false);
      setMovie(null);
    }

    return () => controller.abort();
  }, [routeId]);

  if (loading) {
    return <MovieDetailsSkeleton />;
  }

  if (!movie) {
    return <NotFoundPage />;
  }

  return (
    <div>
      <MovieDetails {...movie} />
    </div>
  );
}
