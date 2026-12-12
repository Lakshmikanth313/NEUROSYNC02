package com.neurosync.app.ui.rehab;

import android.content.Intent;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import com.neurosync.app.R;
import com.neurosync.app.model.ClinicalAssessmentData;

public class AssessmentsFragment extends Fragment {

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container,
                             @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_assessments, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        view.findViewById(R.id.btnBarthelAssessment).setOnClickListener(
                v -> openAssessment(ClinicalAssessmentData.BARTHEL));
        view.findViewById(R.id.btnBergAssessment).setOnClickListener(
                v -> openAssessment(ClinicalAssessmentData.BERG));
        view.findViewById(R.id.btnFmaAssessment).setOnClickListener(
                v -> openAssessment(ClinicalAssessmentData.FMA_UE));
    }

    private void openAssessment(String scaleKey) {
        Intent intent = new Intent(requireContext(), ClinicalAssessmentActivity.class);
        intent.putExtra(ClinicalAssessmentActivity.EXTRA_SCALE_KEY, scaleKey);
        startActivity(intent);
    }
}
