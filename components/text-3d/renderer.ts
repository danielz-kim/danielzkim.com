import { createProgram } from "@/components/gl";
import type { TextField } from "./sdf";
import { FRAGMENT, VERTEX } from "./shader";

// Browsers allow only about 16 WebGL canvases per page, so every heading is
// drawn by this one, then copied onto its own ordinary canvas.

export interface Pose {
  tiltX: number;
  tiltY: number;
  lightX: number;
  lightY: number;
}

export interface TextRenderer {
  upload: (field: TextField) => WebGLTexture | null;
  release: (texture: WebGLTexture | null) => void;
  /** Draws onto `target`; `em` is the font size in target pixels. */
  draw: (
    target: CanvasRenderingContext2D,
    texture: WebGLTexture,
    field: TextField,
    em: number,
    pose: Pose
  ) => void;
  lost: () => boolean;
}

let shared: TextRenderer | null | undefined;

function create(): TextRenderer | null {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: false });
  const program = gl && createProgram(gl, VERTEX, FRAGMENT);
  if (!gl || !program) return null;

  const u = {
    area: program.uniform("area"),
    extent: program.uniform("extent"),
    pixel: program.uniform("pixel"),
    tilt: program.uniform("tilt"),
    light: program.uniform("light"),
  };

  return {
    lost: () => gl.isContextLost(),
    release: (texture) => gl.deleteTexture(texture),
    upload: (field) => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.R16F, field.cols, field.rows, 0, gl.RED, gl.FLOAT, field.data
      );
      for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
        gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
      }
      for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
        gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
      }
      return texture;
    },
    draw: (target, texture, field, em, pose) => {
      const { width, height } = target.canvas;
      // Only ever grows, as resizing is slow.
      if (canvas.width < width) canvas.width = width;
      if (canvas.height < height) canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform2f(u.area, field.width, field.height);
      gl.uniform2f(u.extent, width / em / 2, height / em / 2);
      gl.uniform1f(u.pixel, 1 / em);
      gl.uniform2f(u.tilt, pose.tiltX, pose.tiltY);
      gl.uniform3f(u.light, pose.lightX, pose.lightY, 2.4);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      target.clearRect(0, 0, width, height);
      target.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height);
    },
  };
}

/** The shared renderer, or null where WebGL isn't available. */
export function getTextRenderer() {
  if (shared === undefined) shared = create();
  return shared && !shared.lost() ? shared : null;
}
