export type AlbumSearchResult = {
  mbid: string;
  title: string;
  artist: string;
  artistMbid: string | null;
  year: number | null;
  /** MusicBrainz first-release-date, which may be partial (year or month). */
  releaseDate?: string | null;
  primaryType: string | null;
  secondaryTypes?: string[];
  coverUrl: string;
  score: number;
};

export type SearchAlbumResult = AlbumSearchResult & {
  trackedAlbumId: string | null;
};

export type ArtistSearchResult = {
  mbid: string;
  name: string;
  sortName: string;
  disambiguation: string | null;
  type: string | null;
  country: string | null;
  score: number;
};

export type SearchResult =
  | { kind: "artist"; artist: ArtistSearchResult }
  | { kind: "album"; album: SearchAlbumResult };

export type ReleaseGroupDetails = {
  mbid: string;
  title: string;
  artist: string;
  artistMbid: string | null;
  year: number | null;
  primaryType: string | null;
  genres: string[];
};

export type Track = {
  position: number;
  title: string;
  length: number | null;
  recordingMbid: string | null;
};

export type ReleaseGroupEnrichment = {
  tracks: Track[];
  label: string | null;
  catalogNumber: string | null;
  artworkCredit: string | null;
};
