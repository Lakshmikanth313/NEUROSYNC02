package com.neurosync.app.ui.rehab;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.util.AttributeSet;
import android.view.View;

import androidx.annotation.Nullable;

import com.google.mlkit.vision.pose.Pose;
import com.google.mlkit.vision.pose.PoseLandmark;

public final class PoseOverlayView extends View {

    private static final float MIN_LANDMARK_CONFIDENCE = 0.55f;
    private static final int[][] SKELETON_EDGES = {
            {PoseLandmark.LEFT_EAR, PoseLandmark.LEFT_SHOULDER},
            {PoseLandmark.RIGHT_EAR, PoseLandmark.RIGHT_SHOULDER},
            {PoseLandmark.LEFT_SHOULDER, PoseLandmark.RIGHT_SHOULDER},
            {PoseLandmark.LEFT_SHOULDER, PoseLandmark.LEFT_ELBOW},
            {PoseLandmark.LEFT_ELBOW, PoseLandmark.LEFT_WRIST},
            {PoseLandmark.RIGHT_SHOULDER, PoseLandmark.RIGHT_ELBOW},
            {PoseLandmark.RIGHT_ELBOW, PoseLandmark.RIGHT_WRIST},
            {PoseLandmark.LEFT_SHOULDER, PoseLandmark.LEFT_HIP},
            {PoseLandmark.RIGHT_SHOULDER, PoseLandmark.RIGHT_HIP},
            {PoseLandmark.LEFT_HIP, PoseLandmark.RIGHT_HIP},
            {PoseLandmark.LEFT_HIP, PoseLandmark.LEFT_KNEE},
            {PoseLandmark.LEFT_KNEE, PoseLandmark.LEFT_ANKLE},
            {PoseLandmark.RIGHT_HIP, PoseLandmark.RIGHT_KNEE},
            {PoseLandmark.RIGHT_KNEE, PoseLandmark.RIGHT_ANKLE}
    };

    private final Paint bonePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint jointPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private Pose pose;
    private int frameWidth;
    private int frameHeight;
    private int rotationDegrees;
    private boolean mirrored;

    public PoseOverlayView(Context context, @Nullable AttributeSet attrs) {
        super(context, attrs);
        bonePaint.setColor(0xFF39E6D0);
        bonePaint.setStyle(Paint.Style.STROKE);
        bonePaint.setStrokeCap(Paint.Cap.ROUND);
        bonePaint.setStrokeWidth(getResources().getDisplayMetrics().density * 4f);

        jointPaint.setColor(0xFFFFFFFF);
        jointPaint.setStyle(Paint.Style.FILL);
    }

    public void setPose(Pose pose, int width, int height,
                        int rotationDegrees, boolean mirrored) {
        this.pose = pose;
        this.frameWidth = width;
        this.frameHeight = height;
        this.rotationDegrees = rotationDegrees;
        this.mirrored = mirrored;
        invalidate();
    }

    public void clearPose() {
        pose = null;
        invalidate();
    }

    public static int visibleLandmarkCount(Pose pose) {
        if (pose == null) return 0;
        int visible = 0;
        for (PoseLandmark landmark : pose.getAllPoseLandmarks()) {
            if (landmark.getInFrameLikelihood() >= MIN_LANDMARK_CONFIDENCE) {
                visible++;
            }
        }
        return visible;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (pose == null || frameWidth <= 0 || frameHeight <= 0) return;

        boolean rotated = rotationDegrees == 90 || rotationDegrees == 270;
        float orientedWidth = rotated ? frameHeight : frameWidth;
        float orientedHeight = rotated ? frameWidth : frameHeight;
        float scale = Math.max(
                getWidth() / orientedWidth,
                getHeight() / orientedHeight);
        float offsetX = (getWidth() - orientedWidth * scale) / 2f;
        float offsetY = (getHeight() - orientedHeight * scale) / 2f;

        for (int[] edge : SKELETON_EDGES) {
            PoseLandmark first = pose.getPoseLandmark(edge[0]);
            PoseLandmark second = pose.getPoseLandmark(edge[1]);
            if (!isVisible(first) || !isVisible(second)) continue;
            float firstX = mapX(first.getPosition().x, orientedWidth, scale, offsetX);
            float firstY = mapY(first.getPosition().y, scale, offsetY);
            float secondX = mapX(second.getPosition().x, orientedWidth, scale, offsetX);
            float secondY = mapY(second.getPosition().y, scale, offsetY);
            canvas.drawLine(firstX, firstY, secondX, secondY, bonePaint);
        }

        float radius = getResources().getDisplayMetrics().density * 5f;
        for (PoseLandmark landmark : pose.getAllPoseLandmarks()) {
            if (!isVisible(landmark)) continue;
            float x = mapX(landmark.getPosition().x, orientedWidth, scale, offsetX);
            float y = mapY(landmark.getPosition().y, scale, offsetY);
            canvas.drawCircle(x, y, radius, jointPaint);
        }
    }

    private float mapX(float x, float width, float scale, float offset) {
        float adjustedX = mirrored ? width - x : x;
        return offset + adjustedX * scale;
    }

    private float mapY(float y, float scale, float offset) {
        return offset + y * scale;
    }

    private boolean isVisible(@Nullable PoseLandmark landmark) {
        return landmark != null
                && landmark.getInFrameLikelihood() >= MIN_LANDMARK_CONFIDENCE;
    }
}
