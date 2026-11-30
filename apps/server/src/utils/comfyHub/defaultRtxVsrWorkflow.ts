const rtxVsrApiWorkflow = {
  "1": {
    class_type: "SolodramaRtxVsr",
    inputs: {
      video: "",
      width: 1080,
      height: 1920,
      fps: 30,
      quality: "ULTRA",
      crf: 18,
      filename_prefix: "solodrama_rtx_vsr",
    },
    _meta: { title: "SoloDrama RTX VSR 1080p" },
  },
};

const rtxVsrMapping = {
  videos: [["1", "video"]],
  prefix: ["1", "filename_prefix"],
  extra: {
    outputWidth: ["1", "width"],
    outputHeight: ["1", "height"],
    frameRate: ["1", "fps"],
    quality: ["1", "quality"],
    crf: ["1", "crf"],
  },
};

export default { rtxVsrApiWorkflow, rtxVsrMapping };
