package com.neurosync.app.ui.rehab;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.util.AttributeSet;
import android.view.View;

import androidx.annotation.Nullable;

import com.google.mlkit.vision.pose.Pose;
import com.google.mlkit.vision.pose.PoseLandmark;

public final class PhotoPoseOverlayView extends View {

    private final Paint imagePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint skeletonPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pointPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private Bitmap bitmap;
    private Pose pose;
    private int jointA;
    private int vertex;
    private int jointC;

    public PhotoPoseOverlayView(Context context, @Nullable AttributeSet attrs) {
        super(context, attrs);
        skeletonPaint.setColor(Color.rgb(0, 230, 190));
        skeletonPaint.setStyle(Paint.Style.STROKE);
        skeletonPaint.setStrokeCap(Paint.Cap.ROUND);
        skeletonPaint.setStrokeJoin(Paint.Join.ROUND);
        pointPaint.setColor(Color.rgb(255, 200, 80));
        pointPaint.setStyle(Paint.Style.FILL);
        setContentDescription("Selected photo with detected pose joints");
    }

    public void setMeasurement(@Nullable Bitmap bitmap, @Nullable Pose pose,
                               int jointA, int vertex, int jointC) {
        this.bitmap = bitmap;
        this.pose = pose;
        this.jointA = jointA;
        this.vertex = vertex;
        this.jointC = jointC;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (bitmap == null || bitmap.isRecycled()) {
            return;
        }

        float scale = Math.min(
                getWidth() / (float) bitmap.getWidth(),
                getHeight() / (float) bitmap.getHeight());
        float left = (getWidth() - bitmap.getWidth() * scale) / 2f;
        float top = (getHeight() - bitmap.getHeight() * scale) / 2f;
        RectF destination = new RectF(
                left,
                top,
                left + bitmap.getWidth() * scale,
                top + bitmap.getHeight() * scale);
        canvas.drawBitmap(bitmap, null, destination, imagePaint);

        if (pose == null) {
            return;
        }
        PoseLandmark first = pose.getPoseLandmark(jointA);
        PoseLandmark middle = pose.getPoseLandmark(vertex);
        PoseLandmark last = pose.getPoseLandmark(jointC);
        if (first == null || middle == null || last == null) {
            return;
        }

        float lineWidth = Math.max(3f, 4f * scale);
        float pointRadius = Math.max(5f, 7f * scale);
        skeletonPaint.setStrokeWidth(lineWidth);
        float firstX = left + first.getPosition().x * scale;
        float firstY = top + first.getPosition().y * scale;
        float middleX = left + middle.getPosition().x * scale;
        float middleY = top + middle.getPosition().y * scale;
        float lastX = left + last.getPosition().x * scale;
        float lastY = top + last.getPosition().y * scale;
        canvas.drawLine(firstX, firstY, middleX, middleY, skeletonPaint);
        canvas.drawLine(middleX, middleY, lastX, lastY, skeletonPaint);
        canvas.drawCircle(firstX, firstY, pointRadius, pointPaint);
        canvas.drawCircle(middleX, middleY, pointRadius, pointPaint);
        canvas.drawCircle(lastX, lastY, pointRadius, pointPaint);
    }
}
